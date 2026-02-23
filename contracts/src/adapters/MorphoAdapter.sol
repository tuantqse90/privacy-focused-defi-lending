// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ILendingAdapter} from "../interfaces/ILendingAdapter.sol";
import {IMorpho} from "../interfaces/IMorpho.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @title MorphoAdapter
/// @notice Adapter that implements the ILendingAdapter interface for Morpho V2.
/// @dev Wraps Morpho V2 protocol calls behind the unified ILendingAdapter interface,
///      enabling the PrivacyVault to interact with Morpho through a standardised API.
///      All token approvals use SafeERC20 and only the vault can call core operations.
contract MorphoAdapter is ILendingAdapter {
    using SafeERC20 for IERC20;

    // ──────────────────────────────────────────────────────────────────────────
    // Errors
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Thrown when a function restricted to the PrivacyVault is called by another address.
    error OnlyVault();

    /// @notice Thrown when a function restricted to the owner is called by another address.
    error OnlyOwner();

    /// @notice Thrown when the zero address is provided where a valid address is required.
    error ZeroAddress();

    /// @notice Thrown when a zero amount is provided where a nonzero value is required.
    error ZeroAmount();

    // ──────────────────────────────────────────────────────────────────────────
    // State
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice The address of the PrivacyVault that is authorised to call core lending operations.
    address public immutable vault;

    /// @notice The Morpho V2 protocol contract.
    IMorpho public immutable morpho;

    /// @notice The address of the contract owner (admin).
    address public owner;

    /// @notice Mapping from asset address to its price oracle address.
    mapping(address => address) public assetToOracle;

    /// @notice Mapping from asset address to its liquidation threshold (basis points, e.g. 8250 = 82.5%).
    mapping(address => uint256) public liquidationThresholds;

    /// @notice Mapping from asset address to its liquidation bonus (basis points, e.g. 500 = 5%).
    mapping(address => uint256) public liquidationBonuses;

    /// @notice The close factor representing the max fraction of debt repayable in one liquidation (basis points).
    uint256 public closeFactor;

    // ──────────────────────────────────────────────────────────────────────────
    // Modifiers
    // ──────────────────────────────────────────────────────────────────────────

    /// @dev Restricts access to the PrivacyVault.
    modifier onlyVault() {
        if (msg.sender != vault) revert OnlyVault();
        _;
    }

    /// @dev Restricts access to the contract owner.
    modifier onlyOwner() {
        if (msg.sender != owner) revert OnlyOwner();
        _;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Constructor
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Deploys the MorphoAdapter with the given vault and Morpho V2 addresses.
    /// @param _vault The address of the PrivacyVault contract.
    /// @param _morpho The address of the Morpho V2 protocol contract.
    constructor(address _vault, address _morpho) {
        if (_vault == address(0)) revert ZeroAddress();
        if (_morpho == address(0)) revert ZeroAddress();

        vault = _vault;
        morpho = IMorpho(_morpho);
        owner = msg.sender;
        closeFactor = 5000; // 50% default
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Core Lending Operations
    // ──────────────────────────────────────────────────────────────────────────

    /// @inheritdoc ILendingAdapter
    function supply(address asset, uint256 amount) external override onlyVault {
        if (amount == 0) revert ZeroAmount();

        IERC20(asset).forceApprove(address(morpho), amount);
        morpho.supply(asset, amount, address(this), "");
    }

    /// @inheritdoc ILendingAdapter
    function borrow(address asset, uint256 amount, address recipient) external override onlyVault {
        if (amount == 0) revert ZeroAmount();
        if (recipient == address(0)) revert ZeroAddress();

        morpho.borrow(asset, amount, address(this), recipient);
    }

    /// @inheritdoc ILendingAdapter
    function repay(address asset, uint256 amount) external override onlyVault {
        if (amount == 0) revert ZeroAmount();

        IERC20(asset).forceApprove(address(morpho), amount);
        morpho.repay(asset, amount, address(this), "");
    }

    /// @inheritdoc ILendingAdapter
    function withdraw(address asset, uint256 amount, address recipient) external override onlyVault {
        if (amount == 0) revert ZeroAmount();
        if (recipient == address(0)) revert ZeroAddress();

        morpho.withdraw(asset, amount, address(this), recipient);
    }

    /// @inheritdoc ILendingAdapter
    function liquidate(
        address collateralAsset,
        address debtAsset,
        uint256 debtAmount,
        address borrower
    ) external override onlyVault returns (uint256 collateralSeized) {
        if (debtAmount == 0) revert ZeroAmount();
        if (borrower == address(0)) revert ZeroAddress();

        collateralSeized = morpho.liquidate(borrower, collateralAsset, debtAsset, debtAmount);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Oracle & Risk Parameters
    // ──────────────────────────────────────────────────────────────────────────

    /// @inheritdoc ILendingAdapter
    /// @dev TODO: Integrate real oracle (TWAP). Currently returns a placeholder value of 1e18.
    function getOraclePrice(address /* asset */) external pure override returns (uint256) {
        // TODO: Integrate real oracle using assetToOracle mapping
        return 1e18;
    }

    /// @inheritdoc ILendingAdapter
    /// @dev Returns the configured threshold for the asset, or a default of 8250 (82.5%) if unset.
    function getLiquidationThreshold(address asset) external view override returns (uint256) {
        uint256 threshold = liquidationThresholds[asset];
        if (threshold == 0) {
            return 8250; // Default: 82.5%
        }
        return threshold;
    }

    /// @inheritdoc ILendingAdapter
    /// @dev Returns the configured bonus for the asset, or a default of 500 (5%) if unset.
    function getLiquidationBonus(address asset) external view override returns (uint256) {
        uint256 bonus = liquidationBonuses[asset];
        if (bonus == 0) {
            return 500; // Default: 5%
        }
        return bonus;
    }

    /// @inheritdoc ILendingAdapter
    function getCloseFactor() external view override returns (uint256) {
        return closeFactor;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Metadata
    // ──────────────────────────────────────────────────────────────────────────

    /// @inheritdoc ILendingAdapter
    function protocolName() external pure override returns (string memory) {
        return "Morpho V2";
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Admin Functions
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Sets the price oracle address for a given asset.
    /// @param asset The address of the ERC-20 token.
    /// @param oracle The address of the oracle contract for the asset.
    function setOracle(address asset, address oracle) external onlyOwner {
        if (asset == address(0)) revert ZeroAddress();
        if (oracle == address(0)) revert ZeroAddress();

        assetToOracle[asset] = oracle;
    }

    /// @notice Sets the liquidation threshold for a given asset.
    /// @param asset The address of the ERC-20 token.
    /// @param threshold The liquidation threshold in basis points (e.g. 8250 = 82.5%).
    function setLiquidationThreshold(address asset, uint256 threshold) external onlyOwner {
        if (asset == address(0)) revert ZeroAddress();

        liquidationThresholds[asset] = threshold;
    }

    /// @notice Sets the liquidation bonus for a given asset.
    /// @param asset The address of the ERC-20 token.
    /// @param bonus The liquidation bonus in basis points (e.g. 500 = 5%).
    function setLiquidationBonus(address asset, uint256 bonus) external onlyOwner {
        if (asset == address(0)) revert ZeroAddress();

        liquidationBonuses[asset] = bonus;
    }

    /// @notice Sets the close factor for liquidations.
    /// @param _closeFactor The close factor in basis points (e.g. 5000 = 50%).
    function setCloseFactor(uint256 _closeFactor) external onlyOwner {
        closeFactor = _closeFactor;
    }
}
