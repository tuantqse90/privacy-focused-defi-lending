// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {ILendingAdapter} from "../interfaces/ILendingAdapter.sol";
import {ICToken, IDToken, IMarketManager} from "../interfaces/ICurvance.sol";
import {IAggregatorV3} from "../interfaces/IAggregatorV3.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @title CurvanceAdapter
/// @notice Adapter that implements the ILendingAdapter interface for Curvance protocol.
/// @dev Wraps Curvance's ERC-4626 cToken/dToken model behind the unified ILendingAdapter
///      interface, enabling the PrivacyVault to interact with Curvance through a standardised API.
///      Curvance on Monad mainnet uses:
///        - cTokens (ERC-4626 vaults) for collateral deposits/withdrawals
///        - dTokens (debt tokens) for borrow/repay
///        - MarketManager for collateral activation and liquidation
contract CurvanceAdapter is ILendingAdapter {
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

    /// @notice Thrown when no oracle is configured for the given asset.
    error OracleNotSet(address asset);

    /// @notice Thrown when the oracle price is stale (exceeds maxPriceAge).
    error StaleOraclePrice(address asset, uint256 updatedAt);

    /// @notice Thrown when the oracle returns an invalid (zero or negative) price.
    error InvalidOraclePrice(address asset, int256 price);

    /// @notice Thrown when no cToken is configured for the given asset.
    error CTokenNotSet(address asset);

    /// @notice Thrown when no dToken is configured for the given asset.
    error DTokenNotSet(address asset);

    // ──────────────────────────────────────────────────────────────────────────
    // State
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice The address of the PrivacyVault that is authorised to call core lending operations.
    address public immutable vault;

    /// @notice The Curvance MarketManager contract.
    IMarketManager public immutable marketManager;

    /// @notice The address of the contract owner (admin).
    address public owner;

    /// @notice Mapping from underlying asset address to its Curvance cToken (collateral vault).
    mapping(address => address) public assetToCToken;

    /// @notice Mapping from underlying asset address to its Curvance dToken (debt token).
    mapping(address => address) public assetToDToken;

    /// @notice Mapping from asset address to its price oracle address.
    mapping(address => address) public assetToOracle;

    /// @notice Mapping from asset address to its liquidation threshold (basis points).
    mapping(address => uint256) public liquidationThresholds;

    /// @notice Mapping from asset address to its liquidation bonus (basis points).
    mapping(address => uint256) public liquidationBonuses;

    /// @notice The close factor representing the max fraction of debt repayable in one liquidation (basis points).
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

    /// @notice Deploys the CurvanceAdapter with the given vault and MarketManager addresses.
    /// @param _vault The address of the PrivacyVault contract.
    /// @param _marketManager The address of the Curvance MarketManager contract.
    constructor(address _vault, address _marketManager) {
        if (_vault == address(0)) revert ZeroAddress();
        if (_marketManager == address(0)) revert ZeroAddress();

        vault = _vault;
        marketManager = IMarketManager(_marketManager);
        owner = msg.sender;
        closeFactor = 5000; // 50% default
        maxPriceAge = 3600; // 1 hour default
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Core Lending Operations
    // ──────────────────────────────────────────────────────────────────────────

    /// @inheritdoc ILendingAdapter
    /// @dev Deposits underlying asset into the Curvance cToken vault (ERC-4626) and posts
    ///      the resulting shares as collateral via MarketManager.
    function supply(address asset, uint256 amount) external override onlyVault {
        if (amount == 0) revert ZeroAmount();

        address cToken = assetToCToken[asset];
        if (cToken == address(0)) revert CTokenNotSet(asset);

        // Approve cToken to pull underlying
        IERC20(asset).forceApprove(cToken, amount);

        // Deposit into ERC-4626 cToken vault — shares stay with this adapter
        ICToken(cToken).deposit(amount, address(this));

        // Post collateral to activate it for borrowing
        marketManager.postCollateral(address(this), cToken);
    }

    /// @inheritdoc ILendingAdapter
    /// @dev Borrows underlying asset from the Curvance dToken market, sending tokens to recipient.
    function borrow(address asset, uint256 amount, address recipient) external override onlyVault {
        if (amount == 0) revert ZeroAmount();
        if (recipient == address(0)) revert ZeroAddress();

        address dToken = assetToDToken[asset];
        if (dToken == address(0)) revert DTokenNotSet(asset);

        // Borrow from dToken — tokens sent directly to recipient
        IDToken(dToken).borrow(amount, recipient);
    }

    /// @inheritdoc ILendingAdapter
    /// @dev Repays debt by transferring underlying asset to the Curvance dToken market.
    function repay(address asset, uint256 amount) external override onlyVault {
        if (amount == 0) revert ZeroAmount();

        address dToken = assetToDToken[asset];
        if (dToken == address(0)) revert DTokenNotSet(asset);

        // Approve dToken to pull underlying for repayment
        IERC20(asset).forceApprove(dToken, amount);

        // Repay debt
        IDToken(dToken).repay(amount);
    }

    /// @inheritdoc ILendingAdapter
    /// @dev Withdraws underlying asset from the Curvance cToken vault (ERC-4626).
    function withdraw(address asset, uint256 amount, address recipient) external override onlyVault {
        if (amount == 0) revert ZeroAmount();
        if (recipient == address(0)) revert ZeroAddress();

        address cToken = assetToCToken[asset];
        if (cToken == address(0)) revert CTokenNotSet(asset);

        // Withdraw from ERC-4626 cToken vault — tokens sent to recipient
        ICToken(cToken).withdraw(amount, recipient, address(this));
    }

    /// @inheritdoc ILendingAdapter
    /// @dev Liquidates an undercollateralised position via Curvance MarketManager.
    function liquidate(
        address collateralAsset,
        address debtAsset,
        uint256 debtAmount,
        address borrower
    ) external override onlyVault returns (uint256 collateralSeized) {
        if (debtAmount == 0) revert ZeroAmount();
        if (borrower == address(0)) revert ZeroAddress();

        address cToken = assetToCToken[collateralAsset];
        if (cToken == address(0)) revert CTokenNotSet(collateralAsset);
        address dToken = assetToDToken[debtAsset];
        if (dToken == address(0)) revert DTokenNotSet(debtAsset);

        // Approve dToken to pull debt repayment
        IERC20(debtAsset).forceApprove(dToken, debtAmount);

        // Liquidate via MarketManager
        collateralSeized = marketManager.liquidate(borrower, dToken, cToken, debtAmount);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Oracle & Risk Parameters
    // ──────────────────────────────────────────────────────────────────────────

    /// @inheritdoc ILendingAdapter
    function getOraclePrice(address asset) external view override returns (uint256) {
        address oracle = assetToOracle[asset];
        if (oracle == address(0)) revert OracleNotSet(asset);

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
        if (threshold == 0) return 8250; // Default: 82.5%
        return threshold;
    }

    /// @inheritdoc ILendingAdapter
    function getLiquidationBonus(address asset) external view override returns (uint256) {
        uint256 bonus = liquidationBonuses[asset];
        if (bonus == 0) return 500; // Default: 5%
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
        return "Curvance";
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Admin Functions
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Registers a cToken (collateral vault) for a given underlying asset.
    /// @param asset The address of the underlying ERC-20 token.
    /// @param cToken The address of the Curvance cToken contract for this asset.
    function setCToken(address asset, address cToken) external onlyOwner {
        if (asset == address(0) || cToken == address(0)) revert ZeroAddress();
        assetToCToken[asset] = cToken;
    }

    /// @notice Registers a dToken (debt market) for a given underlying asset.
    /// @param asset The address of the underlying ERC-20 token.
    /// @param dToken The address of the Curvance dToken contract for this asset.
    function setDToken(address asset, address dToken) external onlyOwner {
        if (asset == address(0) || dToken == address(0)) revert ZeroAddress();
        assetToDToken[asset] = dToken;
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

    /// @notice Sets the maximum age for oracle prices to be considered fresh.
    function setMaxPriceAge(uint256 _maxPriceAge) external onlyOwner {
        maxPriceAge = _maxPriceAge;
    }
}
