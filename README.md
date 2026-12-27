# Tinybar Exchange

A classroom NFT exchange on Hedera testnet. Students connect their own HashPack testnet accounts. Test HBAR is free and has no cash value.

## Set up (once)

1. Upload `index.html` to your class site. It must open from an https:// address, not by double-clicking the file.
2. Open the page and go to **Teacher**.
3. Make a free project at dashboard.walletconnect.com, add your site's address to its allowed domains, and paste the Project ID.
4. Connect your own HashPack **testnet** account. Get test HBAR from portal.hedera.com/faucet.
5. Choose **Create the exchange** and approve the 5 transactions. Write down the contract ID.
6. Copy the student link from the Teacher page. It carries both IDs.

To make the plain address open the live exchange, paste both IDs into `window.TINYBAR` near the top of `index.html`.

## Each class

1. Students make a testnet account in HashPack, get test HBAR from the faucet, and open the student link.
2. A few students create collections. You approve them on the Teacher page.
3. Students follow the Lesson page and paste their report into the assignment.

## Network addresses the school must allow

- testnet.mirrornode.hedera.com
- *.walletconnect.com and *.walletconnect.org
- fonts.googleapis.com and fonts.gstatic.com (optional, for the typeface)

## Rules built into the contract

- 2% exchange fee on sales and accepted offers, paid to the teacher account. No exchange fee on pool draws.
- Creator royalty up to 10%, paid by the contract, not by the token itself.
- Offers are held in the contract until accepted or cancelled.
- Only collections the teacher approved can be traded.
- The contract is not audited. Keep it on testnet.

## Files

- `index.html`: the whole site
- `source/`: readable source, the Solidity contract, build steps and tests
