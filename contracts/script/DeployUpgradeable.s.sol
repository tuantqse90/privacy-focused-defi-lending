// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Script.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";

import "../src/ZKVerifier.sol";
import "../src/PrivacyVaultUpgradeable.sol";
import "../src/PositionManagerUpgradeable.sol";
import "../src/Relayer.sol";
import "../src/LiquidationKeyRegistry.sol";
import "../src/ViewKeyRegistry.sol";
import "../src/adapters/MorphoAdapter.sol";

/// @title DeployUpgradeable
/// @notice Foundry deployment script for the UUPS-proxied ZK Privacy Middleware stack.
/// @dev Deploy order (solves circular dependency via address prediction):
///      1. ZKVerifier (immutable)
///      2. PrivacyVaultUpgradeable implementation
///      3. PositionManagerUpgradeable implementation
///      4. ERC1967Proxy for vault (with initialize calldata)
///      5. ERC1967Proxy for position manager (with initialize calldata)
///      6. Relayer (immutable, points to vault proxy)
///      7. MorphoAdapter (immutable, points to vault proxy)
///      8. Register adapter + set VKs
///      9. TimelockController (48h delay)
///      10. Transfer ownership to timelock
///      11. LiquidationKeyRegistry (immutable)
contract DeployUpgradeable is Script {
    function run() external {
        uint256 deployerPrivateKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(deployerPrivateKey);

        vm.startBroadcast(deployerPrivateKey);

        // 1. Deploy ZKVerifier (immutable)
        ZKVerifier zkVerifier = new ZKVerifier(deployer);

        // 2. Deploy implementation contracts (constructors disable initializers)
        PrivacyVaultUpgradeable vaultImpl = new PrivacyVaultUpgradeable();
        PositionManagerUpgradeable pmImpl = new PositionManagerUpgradeable();

        // 3. Predict proxy addresses to solve circular dependency
        //    Current nonce has been incremented by 3 (zkVerifier, vaultImpl, pmImpl).
        //    Next deploy = vault proxy, then PM proxy.
        uint256 nonce = vm.getNonce(deployer);
        address predictedVaultProxy = vm.computeCreateAddress(deployer, nonce);
        address predictedPMProxy = vm.computeCreateAddress(deployer, nonce + 1);

        // 4. Deploy vault proxy with initialize calldata
        //    relayer is set to deployer temporarily (updated after Relayer deploy is optional)
        bytes memory vaultInitData = abi.encodeCall(
            PrivacyVaultUpgradeable.initialize,
            (address(zkVerifier), predictedPMProxy, deployer, deployer)
        );
        ERC1967Proxy vaultProxy = new ERC1967Proxy(address(vaultImpl), vaultInitData);
        require(address(vaultProxy) == predictedVaultProxy, "Vault proxy address mismatch");

        // 5. Deploy PM proxy with initialize calldata
        bytes memory pmInitData = abi.encodeCall(
            PositionManagerUpgradeable.initialize,
            (address(vaultProxy), deployer)
        );
        ERC1967Proxy pmProxy = new ERC1967Proxy(address(pmImpl), pmInitData);
        require(address(pmProxy) == predictedPMProxy, "PM proxy address mismatch");

        // 6. Deploy Relayer (immutable, points to vault proxy)
        Relayer relayer = new Relayer(address(vaultProxy), deployer);

        // 7. Deploy MorphoAdapter (immutable, points to vault proxy)
        address morphoAddress = vm.envOr("MORPHO_POOL_ADDRESS", deployer);
        MorphoAdapter morphoAdapter = new MorphoAdapter(address(vaultProxy), morphoAddress);

        // 8. Register adapter via vault proxy
        PrivacyVaultUpgradeable vaultProxied = PrivacyVaultUpgradeable(address(vaultProxy));
        vaultProxied.registerAdapter(0, address(morphoAdapter));

        // 8b. Deploy per-circuit Noir-generated verifier contracts from pre-compiled bytecodes.
        //     If DEPLOY_CIRCUIT_VERIFIERS=true, reads bytecodes from verifiers-compiled/verifiers.json
        //     and deploys each, registering with ZKVerifier.setCircuitVerifier().
        //     Otherwise, falls back to legacy placeholder VKs.
        bool deployCircuitVerifiers = vm.envOr("DEPLOY_CIRCUIT_VERIFIERS", false);
        if (deployCircuitVerifiers) {
            string memory json = vm.readFile("verifiers-compiled/verifiers.json");
            string[5] memory names = ["Deposit", "Borrow", "Repay", "Withdraw", "Liquidate"];
            for (uint256 i = 0; i < 5; i++) {
                string memory key = string.concat(".", names[i], ".bytecode");
                bytes memory bytecode = vm.parseBytes(vm.parseJsonString(json, key));
                address verifierAddr;
                assembly {
                    verifierAddr := create(0, add(bytecode, 0x20), mload(bytecode))
                }
                require(verifierAddr != address(0), "Circuit verifier deployment failed");
                zkVerifier.setCircuitVerifier(i, verifierAddr);
                console.log(string.concat(names[i], "Verifier:"), verifierAddr);
            }
        } else {
            // Legacy placeholder VKs (for environments without pre-compiled verifiers)
            zkVerifier.setVerificationKey(0, hex"00"); // deposit
            zkVerifier.setVerificationKey(1, hex"00"); // borrow
            zkVerifier.setVerificationKey(2, hex"00"); // repay
            zkVerifier.setVerificationKey(3, hex"00"); // withdraw
            zkVerifier.setVerificationKey(4, hex"00"); // liquidate
        }

        // 9. Register standard denominations (before ownership transfer)
        address tokenAddr = vm.envOr("TOKEN_ADDRESS", address(0));
        if (tokenAddr != address(0)) {
            uint256[] memory ethDenoms = new uint256[](4);
            ethDenoms[0] = 0.1 ether;
            ethDenoms[1] = 1 ether;
            ethDenoms[2] = 10 ether;
            ethDenoms[3] = 100 ether;
            vaultProxied.setAllowedDenominations(tokenAddr, ethDenoms, true);
        }

        // 10. Deploy TimelockController (48h = 172800s delay)
        address[] memory proposers = new address[](1);
        proposers[0] = deployer;
        address[] memory executors = new address[](1);
        executors[0] = deployer;
        TimelockController timelock = new TimelockController(
            172800, // 48 hours
            proposers,
            executors,
            address(0) // no separate admin
        );

        // 11. Transfer ownership of both proxies to timelock
        vaultProxied.transferOwnership(address(timelock));
        PositionManagerUpgradeable(address(pmProxy)).transferOwnership(address(timelock));

        // 12. Deploy LiquidationKeyRegistry (immutable)
        LiquidationKeyRegistry liquidationKeyRegistry = new LiquidationKeyRegistry(deployer);

        // 13. Deploy ViewKeyRegistry (immutable)
        ViewKeyRegistry viewKeyRegistry = new ViewKeyRegistry(deployer);

        vm.stopBroadcast();

        // Log deployed addresses
        console.log("ZKVerifier:", address(zkVerifier));
        console.log("VaultImplementation:", address(vaultImpl));
        console.log("PMImplementation:", address(pmImpl));
        console.log("PrivacyVault:", address(vaultProxy));
        console.log("PositionManager:", address(pmProxy));
        console.log("Relayer:", address(relayer));
        console.log("MorphoAdapter:", address(morphoAdapter));
        console.log("TimelockController:", address(timelock));
        console.log("LiquidationKeyRegistry:", address(liquidationKeyRegistry));
        console.log("ViewKeyRegistry:", address(viewKeyRegistry));
    }
}
