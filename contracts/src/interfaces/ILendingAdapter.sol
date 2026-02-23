// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title ILendingAdapter
/// @notice Unified interface for lending protocol adapters (Morpho V2, Curvance, TownSquare).
/// @dev Each adapter wraps a specific lending protocol behind this common interface so the
///      PrivacyVault can interact with any supported protocol through a single API.
///      All token transfers should use SafeERC20 internally.
interface ILendingAdapter {
    // ──────────────────────────────────────────────────────────────────────────
    // Core Lending Operations
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Supplies (deposits) an asset into the underlying lending protocol.
    /// @dev The caller must have approved this adapter to transfer `amount` of `asset`.
    /// @param asset The address of the ERC-20 token to supply.
    /// @param amount The amount of tokens to supply (in the token's native decimals).
    function supply(address asset, uint256 amount) external;

    /// @notice Borrows an asset from the underlying lending protocol.
    /// @dev The borrowed tokens are sent to `recipient`, which may differ from the caller
    ///      to support the privacy relay pattern.
    /// @param asset The address of the ERC-20 token to borrow.
    /// @param amount The amount of tokens to borrow (in the token's native decimals).
    /// @param recipient The address that will receive the borrowed tokens.
    function borrow(address asset, uint256 amount, address recipient) external;

    /// @notice Repays a debt in the underlying lending protocol.
    /// @dev The caller must have approved this adapter to transfer `amount` of `asset`.
    /// @param asset The address of the ERC-20 token to repay.
    /// @param amount The amount of tokens to repay (in the token's native decimals).
    function repay(address asset, uint256 amount) external;

    /// @notice Withdraws a previously supplied asset from the underlying lending protocol.
    /// @dev The withdrawn tokens are sent to `recipient`, which may differ from the caller
    ///      to support the privacy relay pattern.
    /// @param asset The address of the ERC-20 token to withdraw.
    /// @param amount The amount of tokens to withdraw (in the token's native decimals).
    /// @param recipient The address that will receive the withdrawn tokens.
    function withdraw(address asset, uint256 amount, address recipient) external;

    /// @notice Liquidates an under-collateralised position in the underlying lending protocol.
    /// @dev The caller repays `debtAmount` of the borrower's debt and receives a proportional
    ///      amount of collateral (plus the liquidation bonus).
    /// @param collateralAsset The address of the collateral token to seize.
    /// @param debtAsset The address of the debt token being repaid.
    /// @param debtAmount The amount of debt to repay on behalf of the borrower.
    /// @param borrower The address of the position being liquidated.
    /// @return collateralSeized The amount of collateral tokens seized.
    function liquidate(
        address collateralAsset,
        address debtAsset,
        uint256 debtAmount,
        address borrower
    ) external returns (uint256 collateralSeized);

    // ──────────────────────────────────────────────────────────────────────────
    // Oracle & Risk Parameters
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Returns the oracle price of an asset in the protocol's base denomination.
    /// @dev Should use TWAP pricing, not spot, per the project security rules.
    /// @param asset The address of the ERC-20 token to price.
    /// @return The oracle price (scaled to 18 decimals).
    function getOraclePrice(address asset) external view returns (uint256);

    /// @notice Returns the liquidation threshold for an asset (the LTV at which a position
    ///         becomes eligible for liquidation).
    /// @param asset The address of the ERC-20 token to query.
    /// @return The liquidation threshold (scaled to 18 decimals, e.g., 0.85e18 = 85%).
    function getLiquidationThreshold(address asset) external view returns (uint256);

    /// @notice Returns the liquidation bonus (incentive) for liquidating positions
    ///         collateralised by the given asset.
    /// @param asset The address of the collateral token to query.
    /// @return The liquidation bonus (scaled to 18 decimals, e.g., 0.05e18 = 5%).
    function getLiquidationBonus(address asset) external view returns (uint256);

    /// @notice Returns the close factor, i.e., the maximum fraction of a borrower's debt
    ///         that can be repaid in a single liquidation.
    /// @return The close factor (scaled to 18 decimals, e.g., 0.5e18 = 50%).
    function getCloseFactor() external view returns (uint256);

    // ──────────────────────────────────────────────────────────────────────────
    // Metadata
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Returns the human-readable name of the underlying lending protocol.
    /// @return The protocol name (e.g., "Morpho V2", "Curvance", "TownSquare").
    function protocolName() external pure returns (string memory);
}
