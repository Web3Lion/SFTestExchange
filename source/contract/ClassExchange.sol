// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// Classroom NFT exchange for Hedera TESTNET. Not audited. Do not deploy to mainnet.
/// NFTs stay in each owner's wallet: the exchange moves them only through an allowance
/// the owner signed, and only in the same transaction that pays the owner.
interface INft {
    function transferFrom(address from, address to, uint256 serial) external;
    function ownerOf(uint256 serial) external view returns (address);
}

contract ClassExchange {
    struct Col { address token; bool ok; uint16 royaltyBps; address creator; uint96 poolPrice; }
    struct Sale { address seller; uint32 cid; uint64 serial; uint96 price; }
    struct Bid { address bidder; uint32 cid; uint64 serial; uint96 amount; }
    struct Entry { address seller; uint64 serial; }

    // kinds: 1 submit, 2 approve/block, 3 list, 4 unlist, 5 sale, 6 offer, 7 offer cancelled,
    //        8 offer accepted, 9 pool deposit, 10 pool withdraw, 11 pool draw
    event Act(uint8 kind, uint32 cid, uint64 serial, uint256 amount, address from, address to);

    uint256 public constant FEE_BPS = 200;
    address public immutable owner = msg.sender;
    Col[] cols;
    Sale[] sales;
    Bid[] bids;
    mapping(uint256 => Entry[]) pools;
    mapping(bytes32 => uint256) live; // seller's current listing for a serial, id + 1

    // ---------- collections ----------
    function submit(address token, uint16 royaltyBps, uint96 poolPrice) external {
        require(royaltyBps <= 1000, "Royalty max 10%");
        for (uint256 i; i < cols.length; i++) require(cols[i].token != token, "Already added");
        cols.push(Col(token, msg.sender == owner, royaltyBps, msg.sender, poolPrice));
        emit Act(1, uint32(cols.length - 1), 0, 0, msg.sender, token);
    }

    function setOk(uint32 cid, bool ok) external {
        require(msg.sender == owner, "Teacher only");
        cols[cid].ok = ok;
        emit Act(2, cid, 0, ok ? 1 : 0, msg.sender, address(0));
    }

    function setPoolPrice(uint32 cid, uint96 price) external {
        require(msg.sender == cols[cid].creator || msg.sender == owner, "Creator only");
        require(pools[cid].length == 0, "Pool not empty");
        cols[cid].poolPrice = price;
    }

    // ---------- fixed-price listings ----------
    function list(uint32 cid, uint64 serial, uint96 price) external {
        _open(cid);
        require(price > 0, "Price needed");
        _unlist(cid, serial, msg.sender);
        sales.push(Sale(msg.sender, cid, serial, price));
        live[_key(cid, serial, msg.sender)] = sales.length;
        emit Act(3, cid, serial, price, msg.sender, address(0));
    }

    function unlist(uint32 cid, uint64 serial) external {
        _unlist(cid, serial, msg.sender);
        emit Act(4, cid, serial, 0, msg.sender, address(0));
    }

    function buy(uint256 id) external payable {
        Sale memory s = sales[id];
        require(s.seller != address(0), "No longer listed");
        require(s.seller != msg.sender, "Your own listing");
        require(msg.value == s.price, "Wrong amount");
        _open(s.cid);
        _unlist(s.cid, s.serial, s.seller);
        _move(cols[s.cid].token, s.seller, msg.sender, s.serial);
        _split(s.cid, s.seller, msg.value, FEE_BPS);
        emit Act(5, s.cid, s.serial, msg.value, s.seller, msg.sender);
    }

    // ---------- offers: the HBAR waits in this contract until accepted or cancelled ----------
    function offer(uint32 cid, uint64 serial) external payable {
        _open(cid);
        require(msg.value > 0, "Offer needed");
        bids.push(Bid(msg.sender, cid, serial, uint96(msg.value)));
        emit Act(6, cid, serial, msg.value, msg.sender, address(0));
    }

    function cancelOffer(uint256 id) external {
        Bid memory b = bids[id];
        require(b.bidder == msg.sender, "Not your offer");
        delete bids[id];
        _pay(msg.sender, b.amount);
        emit Act(7, b.cid, b.serial, b.amount, msg.sender, address(0));
    }

    function acceptOffer(uint256 id) external {
        Bid memory b = bids[id];
        require(b.bidder != address(0), "Offer is gone");
        require(b.bidder != msg.sender, "Your own offer");
        _open(b.cid);
        delete bids[id];
        _unlist(b.cid, b.serial, msg.sender);
        _move(cols[b.cid].token, msg.sender, b.bidder, b.serial);
        _split(b.cid, msg.sender, b.amount, FEE_BPS);
        emit Act(8, b.cid, b.serial, b.amount, msg.sender, b.bidder);
    }

    // ---------- forever mint pool: one price, random serial, paid to that serial's depositor ----------
    function deposit(uint32 cid, uint64 serial) external {
        _open(cid);
        require(cols[cid].poolPrice > 0, "No pool");
        Entry[] storage p = pools[cid];
        for (uint256 i; i < p.length; i++) require(p[i].serial != serial || p[i].seller != msg.sender, "Already in pool");
        _unlist(cid, serial, msg.sender);
        p.push(Entry(msg.sender, serial));
        emit Act(9, cid, serial, 0, msg.sender, address(0));
    }

    function withdraw(uint32 cid, uint64 serial) external {
        Entry[] storage p = pools[cid];
        for (uint256 i; i < p.length; i++) {
            if (p[i].serial == serial && p[i].seller == msg.sender) {
                p[i] = p[p.length - 1];
                p.pop();
                emit Act(10, cid, serial, 0, msg.sender, address(0));
                return;
            }
        }
        revert("Not in pool");
    }

    function draw(uint32 cid) external payable {
        _open(cid);
        Col memory c = cols[cid];
        require(c.poolPrice > 0 && msg.value == c.poolPrice, "Wrong amount");
        Entry[] storage p = pools[cid];
        require(p.length > 0, "Pool empty");
        // Hedera's own pseudorandom number system contract (HIP-351)
        (bool ok, bytes memory r) = address(0x169).call(abi.encodeWithSignature("getPseudorandomSeed()"));
        require(ok && r.length >= 32, "No random seed");
        uint256 i = uint256(abi.decode(r, (bytes32))) % p.length;
        uint256 mine;
        for (uint256 n; n < 24 && mine < p.length; n++) {
            if (i >= p.length) i = 0;
            Entry memory e = p[i];
            if (e.seller == msg.sender) { mine++; i++; continue; } // you never draw your own deposit
            p[i] = p[p.length - 1];
            p.pop();
            // an entry whose owner moved it or revoked the allowance drops out and the next one is tried
            try this.selfMove(c.token, e.seller, msg.sender, e.serial) {
                _split(cid, e.seller, msg.value, 0);
                emit Act(11, cid, e.serial, msg.value, e.seller, msg.sender);
                return;
            } catch {}
        }
        revert("Nothing to draw");
    }

    function selfMove(address token, address from, address to, uint256 serial) external {
        require(msg.sender == address(this));
        _move(token, from, to, serial);
    }

    // ---------- reads ----------
    function getCols() external view returns (Col[] memory) { return cols; }
    function getPool(uint32 cid) external view returns (Entry[] memory) { return pools[cid]; }

    function getSales(uint256 from) external view returns (Sale[] memory out) {
        out = new Sale[](_size(from, sales.length));
        for (uint256 i; i < out.length; i++) out[i] = sales[from + i];
    }

    function getBids(uint256 from) external view returns (Bid[] memory out) {
        out = new Bid[](_size(from, bids.length));
        for (uint256 i; i < out.length; i++) out[i] = bids[from + i];
    }

    // ---------- internals ----------
    function _size(uint256 from, uint256 len) private pure returns (uint256) {
        return from >= len ? 0 : len - from > 200 ? 200 : len - from;
    }
    function _open(uint32 cid) private view { require(cols[cid].ok, "Not approved by teacher"); }
    function _key(uint32 cid, uint64 serial, address who) private pure returns (bytes32) {
        return keccak256(abi.encode(cid, serial, who));
    }
    function _unlist(uint32 cid, uint64 serial, address who) private {
        bytes32 k = _key(cid, serial, who);
        uint256 id = live[k];
        if (id > 0) { delete sales[id - 1]; delete live[k]; }
    }
    function _move(address token, address from, address to, uint256 serial) private {
        address before = INft(token).ownerOf(serial);
        INft(token).transferFrom(from, to, serial);
        require(INft(token).ownerOf(serial) != before, "NFT did not move");
    }
    function _split(uint32 cid, address seller, uint256 amount, uint256 feeBps) private {
        uint256 fee = amount * feeBps / 10000;
        uint256 royalty = seller == cols[cid].creator ? 0 : amount * cols[cid].royaltyBps / 10000;
        _pay(owner, fee);
        _pay(cols[cid].creator, royalty);
        _pay(seller, amount - fee - royalty);
    }
    function _pay(address to, uint256 amount) private {
        if (amount == 0) return;
        (bool ok, ) = to.call{value: amount}("");
        require(ok, "Payment failed");
    }
}
