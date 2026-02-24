// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Script.sol";
import "../src/ZKVerifier.sol";
import "../src/PositionManager.sol";
import "../src/PrivacyVault.sol";
import "../src/Relayer.sol";
import "../src/LiquidationKeyRegistry.sol";
import "../src/adapters/MorphoAdapter.sol";

/// @title Deploy
/// @notice Foundry deployment script for the ZK Privacy Middleware stack.
/// @dev Deploys contracts in dependency order, using CREATE address prediction to resolve the
///      circular dependency between PositionManager (needs vault address) and PrivacyVault
///      (needs PositionManager address).
///
///      Deploy order:
///      1. ZKVerifier
///      2. PositionManager (with predicted vault address)
///      3. PrivacyVault
///      4. Relayer
///      5. MorphoAdapter
///      6. Register adapter and set placeholder verification keys
contract Deploy is Script {
    function run() external {
        uint256 deployerPrivateKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(deployerPrivateKey);

        vm.startBroadcast(deployerPrivateKey);

        // 1. Deploy ZKVerifier
        ZKVerifier zkVerifier = new ZKVerifier(deployer);

        // 2. Deploy PositionManager with predicted vault address.
        //    After ZKVerifier deployment the deployer nonce has incremented by 1.
        //    PositionManager will be deployed at the current nonce, and PrivacyVault at nonce + 1.
        uint256 nonce = vm.getNonce(deployer);
        address predictedVault = vm.computeCreateAddress(deployer, nonce + 1);

        PositionManager positionManager = new PositionManager(predictedVault);

        // 3. Deploy PrivacyVault (relayer address set to deployer temporarily)
        address relayerPlaceholder = deployer;
        PrivacyVault vault = new PrivacyVault(
            address(zkVerifier),
            address(positionManager),
            relayerPlaceholder,
            deployer
        );

        require(address(vault) == predictedVault, "Vault address mismatch");

        // 4. Deploy Relayer
        Relayer relayer = new Relayer(address(vault), deployer);

        // 5. Deploy MorphoAdapter (uses env var for Morpho pool address, defaults to deployer for testing)
        address morphoAddress = vm.envOr("MORPHO_POOL_ADDRESS", deployer);
        MorphoAdapter morphoAdapter = new MorphoAdapter(address(vault), morphoAddress);

        // 6. Register adapter with protocol ID 0
        vault.registerAdapter(0, address(morphoAdapter));

        // 7. Register standard denominations for the mock token
        //    In production, call setAllowedDenominations per asset after deployment.
        address mockToken = vm.envOr("TOKEN_ADDRESS", address(0));
        if (mockToken != address(0)) {
            uint256[] memory ethDenoms = new uint256[](4);
            ethDenoms[0] = 0.1 ether;
            ethDenoms[1] = 1 ether;
            ethDenoms[2] = 10 ether;
            ethDenoms[3] = 100 ether;
            vault.setAllowedDenominations(mockToken, ethDenoms, true);
        }

        // 8. Set placeholder verification keys for all circuits
        zkVerifier.setVerificationKey(0, hex"00"); // deposit
        zkVerifier.setVerificationKey(1, hex"00"); // borrow
        zkVerifier.setVerificationKey(2, hex"00"); // repay
        zkVerifier.setVerificationKey(3, hex"00"); // withdraw
        zkVerifier.setVerificationKey(4, hex"00"); // liquidate

        // 9. Deploy LiquidationKeyRegistry
        LiquidationKeyRegistry liquidationKeyRegistry = new LiquidationKeyRegistry(deployer);

        vm.stopBroadcast();

        // Log deployed addresses for reference
        console.log("ZKVerifier:", address(zkVerifier));
        console.log("PositionManager:", address(positionManager));
        console.log("PrivacyVault:", address(vault));
        console.log("Relayer:", address(relayer));
        console.log("MorphoAdapter:", address(morphoAdapter));
        console.log("LiquidationKeyRegistry:", address(liquidationKeyRegistry));
    }
}
