// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {TeraRegistry} from "../src/TeraRegistry.sol";

/// @notice Deploys TeraRegistry with PLATFORM_ADDRESS as the initial owner.
/// @dev The deployer key comes from the CLI (`--account <keystore>`), never from this file or env.
contract Deploy is Script {
    function run() external returns (TeraRegistry registry) {
        address initialOwner = vm.envAddress("PLATFORM_ADDRESS");
        require(initialOwner != address(0), "PLATFORM_ADDRESS is zero");

        // Sepolia only (31337 = local anvil for testing). The deployer wallet is testnet-only.
        require(block.chainid == 11155111 || block.chainid == 31337, "Sepolia only");
        vm.startBroadcast();
        registry = new TeraRegistry(initialOwner);
        vm.stopBroadcast();

        console.log("TeraRegistry deployed at:", address(registry));
        console.log("Owner:", registry.owner());
        console.log("Chain id:", block.chainid);
    }
}
