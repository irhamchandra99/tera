// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {TeraRegistry} from "../src/TeraRegistry.sol";

/// @notice Smoke test against a deployed TeraRegistry: seal one sample docId, then read it back with getSeal.
/// @dev Contract address comes from env TERA_CONTRACT_ADDRESS. A sealed docId is permanent, so each run
///      needs a fresh SMOKE_DOC_ID (format ^TERA-[A-Z0-9]{8}$). Sample hashes are SHA-256 of fixed strings.
contract Smoke is Script {
    function run() external {
        // Sepolia only (31337 = local anvil for testing). The deployer wallet is testnet-only.
        require(block.chainid == 11155111 || block.chainid == 31337, "Sepolia only");
        TeraRegistry registry = TeraRegistry(vm.envAddress("TERA_CONTRACT_ADDRESS"));
        string memory docId = vm.envOr("SMOKE_DOC_ID", string("TERA-SMOKE001"));

        bytes32 dataHash = sha256(bytes("tera smoke test data"));
        bytes32 fileHash = sha256(bytes("tera smoke test file"));

        (,, uint64 before) = registry.getSeal(docId);
        require(before == 0, "docId already sealed, set a new SMOKE_DOC_ID");

        vm.startBroadcast();
        registry.seal(docId, dataHash, fileHash);
        vm.stopBroadcast();

        (bytes32 gotData, bytes32 gotFile, uint64 sealedAt) = registry.getSeal(docId);
        require(gotData == dataHash, "dataHash mismatch");
        require(gotFile == fileHash, "fileHash mismatch");
        require(sealedAt != 0, "sealedAt is zero");

        console.log("docId:", docId);
        console.log("dataHash:");
        console.logBytes32(gotData);
        console.log("fileHash:");
        console.logBytes32(gotFile);
        console.log("sealedAt:", sealedAt);
    }
}
