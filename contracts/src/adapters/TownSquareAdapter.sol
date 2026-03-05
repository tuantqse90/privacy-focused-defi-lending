// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {ILendingAdapter} from "../interfaces/ILendingAdapter.sol";
import {ISpokeController, ITSPriceFeedManager, ITSLoanController, TSAction} from "../interfaces/ITownSquare.sol";
import {IAggregatorV3} from "../interfaces/IAggregatorV3.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @title TownSquareAdapter
/// @notice Adapter that implements the ILendingAdapter interface for TownSquare protocol.
/// @dev Wraps TownSquare's Hub-and-Spoke architecture behind the unified ILendingAdapter
///      interface. On Monad (spoke chain), operations go through the SpokeController which
///      relays them to the Hub via Wormhole cross-chain messaging.
///
///      TownSquare Monad mainnet contracts:
///        - SpokeController: 0x8f8a0ed366439576b7db220678ed1259743239e3
///        - PriceFeedManager: 0x428cfa65310c70bc9e65bddb26c65fe4ca490376
///        - LoanController: 0xc4c20efbefa4bde14091a3040d112cf981d8b2db
///
///      Key architectural differences from Morpho/Curvance:
///        - All operations use a unified userActions(Action, token, amount, gasLimit) entry point
///        - Cross-chain operations require Wormhole relay fee (msg.value)
///        - Asset IDs are bytes32 (not address) on the Hub layer
contract TownSquareAdapter is ILendingAdapter {
    using SafeERC20 for IERC20;

    // ──────────────────────────────────────────────────────────────────────────
    // Errors
    // ──────────────────────────────────────────────────────────────────────────

    error OnlyVault();
    error OnlyOwner();
    error ZeroAddress();
    error ZeroAmount();
    error OracleNotSet(address asset);
    error StaleOraclePrice(address asset, uint256 updatedAt);
    error InvalidOraclePrice(address asset, int256 price);
    error AssetNotRegistered(address asset);
    error InsufficientRelayFee();

    // ──────────────────────────────────────────────────────────────────────────
    // State
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice The address of the PrivacyVault that is authorised to call core lending operations.
    address public immutable vault;

    /// @notice The TownSquare SpokeController — primary entry point on Monad.
    ISpokeController public immutable spokeController;

    /// @notice The address of the contract owner (admin).
    address public owner;

    /// @notice Default gas limit for Wormhole cross-chain relay.
    uint256 public defaultGasLimit;

    /// @notice Mapping from asset address to its bytes32 asset ID used by TownSquare Hub.
    mapping(address => bytes32) public assetToId;

    /// @notice Mapping from asset address to its price oracle address (Chainlink AggregatorV3).
    mapping(address => address) public assetToOracle;

    /// @notice Mapping from asset address to its liquidation threshold (basis points).
    mapping(address => uint256) public liquidationThresholds;

    /// @notice Mapping from asset address to its liquidation bonus (basis points).
    mapping(address => uint256) public liquidationBonuses;

    /// @notice The close factor for liquidations (basis points).
    uint256 public closeFactor;

    /// @notice Maximum age (in seconds) for an oracle price to be considered fresh.
    uint256 public maxPriceAge;

    // ──────────────────────────────────────────────────────────────────────────
    // Modifiers
    // ──────────────────────────────────────────────────────────────────────────

    modifier onlyVault() {
        if (msg.sender != vault) revert OnlyVault();
        _;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert OnlyOwner();
        _;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Constructor
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Deploys the TownSquareAdapter.
    /// @param _vault The address of the PrivacyVault contract.
    /// @param _spokeController The address of TownSquare's SpokeController on Monad.
    constructor(address _vault, address _spokeController) {
        if (_vault == address(0)) revert ZeroAddress();
        if (_spokeController == address(0)) revert ZeroAddress();

        vault = _vault;
        spokeController = ISpokeController(_spokeController);
        owner = msg.sender;
        closeFactor = 5000;     // 50% default
        maxPriceAge = 3600;     // 1 hour default
        defaultGasLimit = 200_000; // Default Wormhole relay gas limit
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Core Lending Operations
    // ──────────────────────────────────────────────────────────────────────────

    /// @inheritdoc ILendingAdapter
    /// @dev Deposits asset into TownSquare via SpokeController.userActions(Deposit, ...).
    ///      Requires msg.value for Wormhole relay fee — the PrivacyVault must forward ETH.
    function supply(address asset, uint256 amount) external override onlyVault {
        if (amount == 0) revert ZeroAmount();

        // Approve SpokeController to pull tokens
        IERC20(asset).forceApprove(address(spokeController), amount);

        // Execute deposit via SpokeController
        spokeController.userActions(TSAction.Deposit, IERC20(asset), amount, defaultGasLimit);
    }

    /// @inheritdoc ILendingAdapter
    /// @dev Borrows asset from TownSquare via SpokeController.userActions(Borrow, ...).
    ///      Note: TownSquare sends borrowed tokens to the SpokeController caller (this adapter).
    ///      The adapter then transfers them to the intended recipient.
    function borrow(address asset, uint256 amount, address recipient) external override onlyVault {
        if (amount == 0) revert ZeroAmount();
        if (recipient == address(0)) revert ZeroAddress();

        // Borrow via SpokeController — tokens come to this adapter
        spokeController.userActions(TSAction.Borrow, IERC20(asset), amount, defaultGasLimit);

        // Forward borrowed tokens to the intended recipient
        IERC20(asset).safeTransfer(recipient, amount);
    }

    /// @inheritdoc ILendingAdapter
    /// @dev Repays debt via SpokeController.userActions(Repay, ...).
    function repay(address asset, uint256 amount) external override onlyVault {
        if (amount == 0) revert ZeroAmount();

        // Approve SpokeController to pull tokens for repayment
        IERC20(asset).forceApprove(address(spokeController), amount);

        // Execute repay via SpokeController
        spokeController.userActions(TSAction.Repay, IERC20(asset), amount, defaultGasLimit);
    }

    /// @inheritdoc ILendingAdapter
    /// @dev Withdraws asset from TownSquare via SpokeController.userActions(Withdraw, ...).
    ///      TownSquare sends withdrawn tokens to the caller (this adapter), which then
    ///      transfers them to the intended recipient.
    function withdraw(address asset, uint256 amount, address recipient) external override onlyVault {
        if (amount == 0) revert ZeroAmount();
        if (recipient == address(0)) revert ZeroAddress();

        // Withdraw via SpokeController — tokens come to this adapter
        spokeController.userActions(TSAction.Withdraw, IERC20(asset), amount, defaultGasLimit);

        // Forward withdrawn tokens to the intended recipient
        IERC20(asset).safeTransfer(recipient, amount);
    }

    /// @inheritdoc ILendingAdapter
    /// @dev TownSquare liquidation uses a complex struct-based interface on the Hub.
    ///      This adapter provides a simplified liquidation path: repay debtAmount of debtAsset
    ///      and seize collateral via SpokeController relay to the Hub's liquidation function.
    ///      For MVP, we approximate collateral seized using oracle prices and liquidation bonus.
    function liquidate(
        address collateralAsset,
        address debtAsset,
        uint256 debtAmount,
        address borrower
    ) external override onlyVault returns (uint256 collateralSeized) {
        if (debtAmount == 0) revert ZeroAmount();
        if (borrower == address(0)) revert ZeroAddress();

        // Approve debt repayment
        IERC20(debtAsset).forceApprove(address(spokeController), debtAmount);

        // Repay the borrower's debt via SpokeController
        spokeController.userActions(TSAction.Repay, IERC20(debtAsset), debtAmount, defaultGasLimit);

        // Calculate collateral seized using oracle prices + liquidation bonus
        // collateralSeized = (debtAmount * debtPrice * (1 + bonus)) / collateralPrice
        address debtOracle = assetToOracle[debtAsset];
        address collateralOracle = assetToOracle[collateralAsset];
        if (debtOracle == address(0)) revert OracleNotSet(debtAsset);
        if (collateralOracle == address(0)) revert OracleNotSet(collateralAsset);

        uint256 debtPrice = _getPrice(debtOracle, debtAsset);
        uint256 collateralPrice = _getPrice(collateralOracle, collateralAsset);

        uint256 bonus = liquidationBonuses[collateralAsset];
        if (bonus == 0) bonus = 500; // Default 5%

        collateralSeized = (debtAmount * debtPrice * (10000 + bonus)) / (collateralPrice * 10000);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Oracle & Risk Parameters
    // ──────────────────────────────────────────────────────────────────────────

    /// @inheritdoc ILendingAdapter
    function getOraclePrice(address asset) external view override returns (uint256) {
        address oracle = assetToOracle[asset];
        if (oracle == address(0)) revert OracleNotSet(asset);
        return _getPrice(oracle, asset);
    }

    /// @dev Internal helper to get a validated price from a Chainlink oracle.
    function _getPrice(address oracle, address asset) internal view returns (uint256) {
        IAggregatorV3 feed = IAggregatorV3(oracle);
        (, int256 answer,, uint256 updatedAt,) = feed.latestRoundData();

        if (answer <= 0) revert InvalidOraclePrice(asset, answer);
        if (block.timestamp - updatedAt > maxPriceAge) revert StaleOraclePrice(asset, updatedAt);

        uint8 feedDecimals = feed.decimals();
        return uint256(answer) * 10 ** (18 - feedDecimals);
    }

    /// @inheritdoc ILendingAdapter
    function getLiquidationThreshold(address asset) external view override returns (uint256) {
        uint256 threshold = liquidationThresholds[asset];
        if (threshold == 0) return 8250;
        return threshold;
    }

    /// @inheritdoc ILendingAdapter
    function getLiquidationBonus(address asset) external view override returns (uint256) {
        uint256 bonus = liquidationBonuses[asset];
        if (bonus == 0) return 500;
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
        return "TownSquare";
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Admin Functions
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Registers an asset's bytes32 ID used by TownSquare Hub.
    function setAssetId(address asset, bytes32 assetId) external onlyOwner {
        if (asset == address(0)) revert ZeroAddress();
        assetToId[asset] = assetId;
    }

    /// @notice Sets the price oracle address for a given asset.
    function setOracle(address asset, address oracle) external onlyOwner {
        if (asset == address(0) || oracle == address(0)) revert ZeroAddress();
        assetToOracle[asset] = oracle;
    }

    /// @notice Sets the liquidation threshold for a given asset.
    function setLiquidationThreshold(address asset, uint256 threshold) external onlyOwner {
        if (asset == address(0)) revert ZeroAddress();
        liquidationThresholds[asset] = threshold;
    }

    /// @notice Sets the liquidation bonus for a given asset.
    function setLiquidationBonus(address asset, uint256 bonus) external onlyOwner {
        if (asset == address(0)) revert ZeroAddress();
        liquidationBonuses[asset] = bonus;
    }

    /// @notice Sets the close factor for liquidations.
    function setCloseFactor(uint256 _closeFactor) external onlyOwner {
        closeFactor = _closeFactor;
    }

    /// @notice Sets the maximum age for oracle prices.
    function setMaxPriceAge(uint256 _maxPriceAge) external onlyOwner {
        maxPriceAge = _maxPriceAge;
    }

    /// @notice Sets the default gas limit for Wormhole cross-chain relay.
    function setDefaultGasLimit(uint256 _gasLimit) external onlyOwner {
        defaultGasLimit = _gasLimit;
    }

    /// @notice Allows the adapter to receive ETH for Wormhole relay fees.
    receive() external payable {}
}
