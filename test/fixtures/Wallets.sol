// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// Test-only contracts. They exist inside the in-memory EVM of the unit tests and are never deployed.
/// A minimal ERC-1271 wallet: valid when `owner` signed the hash.
contract OwnerWallet {
    address public immutable owner;
    constructor(address o) { owner = o; }
    function isValidSignature(bytes32 hash, bytes calldata sig) external view returns (bytes4) {
        if (sig.length != 65) return 0xffffffff;
        bytes32 r = bytes32(sig[0:32]);
        bytes32 s = bytes32(sig[32:64]);
        address who = ecrecover(hash, uint8(sig[64]), r, s);
        return who != address(0) && who == owner ? bytes4(0x1626ba7e) : bytes4(0xffffffff);
    }
}

/// Always reverts, like a wallet that rejects a signature by reverting.
contract RevertingWallet {
    function isValidSignature(bytes32, bytes calldata) external pure returns (bytes4) { revert("no"); }
}

/// A contract with a permissive fallback: answers every call with the word 1, which is not the magic value.
contract SaysYes {
    fallback(bytes calldata) external returns (bytes memory) { return abi.encode(uint256(1)); }
}

/// Deploys OwnerWallet with CREATE2, for ERC-6492 (signed before the wallet is deployed).
contract Factory {
    function deploy(address owner, bytes32 salt) external returns (address) { return address(new OwnerWallet{salt: salt}(owner)); }
}
