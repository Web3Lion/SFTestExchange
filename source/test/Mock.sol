// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
contract MockNft{ // behaves like the HTS facade: needs association and allowance; only entries by contract are via transferFrom
 mapping(uint256=>address) public ownerOf; mapping(uint256=>address) public spender; mapping(address=>mapping(address=>bool)) public all; mapping(address=>bool) public assoc;
 function mint(address t,uint256 s) external{ownerOf[s]=t;assoc[t]=true;}
 function associate(address a) external{assoc[a]=true;}
 function approve(address o,address s,uint256 n,bool on) external{require(ownerOf[n]==o);spender[n]=on?s:address(0);}
 function approveAll(address o,address s,bool on) external{all[o][s]=on;}
 function transferFrom(address f,address t,uint256 s) external{require(ownerOf[s]==f,"not owner");require(f!=t);require(assoc[t],"TOKEN_NOT_ASSOCIATED");require(msg.sender==spender[s]||all[f][msg.sender]||msg.sender==f,"no allowance");ownerOf[s]=t;spender[s]=address(0);}
}
contract MockRand{ fallback() external{bytes32 r=keccak256(abi.encode(block.number,gasleft()));assembly{mstore(0,r) return(0,32)}} }
