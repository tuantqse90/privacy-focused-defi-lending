// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Script.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";

/// @title UpgradeProxy
/// @notice Two-phase UUPS upgrade script via TimelockController.
/// @dev Phase 1: Schedule the upgrade (timelock.schedule).
///      Phase 2: Execute the upgrade after the delay (timelock.execute).
///
/// Required env vars:
///   DEPLOYER_PRIVATE_KEY  — Proposer/executor key
///   TIMELOCK_ADDRESS      — TimelockController address
///   PROXY_ADDRESS         — Proxy to upgrade
///   NEW_IMPL_ADDRESS      — New implementation contract address
///   UPGRADE_PHASE         — 1 (schedule) or 2 (execute)
///
/// Optional env vars:
///   UPGRADE_SALT          — bytes32 salt for timelock operation (default: 0)
///   TIMELOCK_DELAY        — Override delay for scheduling (default: read from timelock)
contract UpgradeProxy is Script {
    function run() external {
        uint256 deployerPrivateKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address timelockAddr = vm.envAddress("TIMELOCK_ADDRESS");
        address proxyAddr = vm.envAddress("PROXY_ADDRESS");
        address newImplAddr = vm.envAddress("NEW_IMPL_ADDRESS");
        uint256 phase = vm.envUint("UPGRADE_PHASE");

        bytes32 salt = vm.envOr("UPGRADE_SALT", bytes32(0));

        TimelockController timelock = TimelockController(payable(timelockAddr));

        // Build the upgrade calldata: upgradeToAndCall(newImpl, "")
        bytes memory upgradeCalldata = abi.encodeCall(
            UUPSUpgradeable.upgradeToAndCall,
            (newImplAddr, "")
        );

        vm.startBroadcast(deployerPrivateKey);

        if (phase == 1) {
            // Phase 1: Schedule
            uint256 delay = vm.envOr("TIMELOCK_DELAY", timelock.getMinDelay());

            bytes32 opId = timelock.hashOperation(
                proxyAddr,
                0,
                upgradeCalldata,
                bytes32(0), // predecessor
                salt
            );

            require(!timelock.isOperation(opId), "Operation already scheduled");

            timelock.schedule(
                proxyAddr,
                0,
                upgradeCalldata,
                bytes32(0), // predecessor
                salt,
                delay
            );

            console.log("Upgrade scheduled.");
            console.log("Operation ID:", vm.toString(opId));
            console.log("Delay (seconds):", delay);
            console.log("Execute after:", block.timestamp + delay);
        } else if (phase == 2) {
            // Phase 2: Execute
            bytes32 opId = timelock.hashOperation(
                proxyAddr,
                0,
                upgradeCalldata,
                bytes32(0),
                salt
            );

            require(timelock.isOperationReady(opId), "Operation not ready (still in timelock)");

            timelock.execute(
                proxyAddr,
                0,
                upgradeCalldata,
                bytes32(0),
                salt
            );

            console.log("Upgrade executed.");
            console.log("Proxy:", proxyAddr);
            console.log("New implementation:", newImplAddr);
        } else {
            revert("UPGRADE_PHASE must be 1 (schedule) or 2 (execute)");
        }

        vm.stopBroadcast();
    }
}
