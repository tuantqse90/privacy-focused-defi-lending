// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title IMorpho
/// @notice Simplified external interface for Morpho V2, used by the MorphoAdapter.
/// @dev This is a minimal subset of the Morpho V2 protocol interface containing only the
///      functions required by our lending adapter. It does not represent the full Morpho API.
interface IMorpho {
    /// @notice Supplies an asset to a Morpho V2 market on behalf of a specified address.
    /// @param asset The address of the ERC-20 token to supply.
    /// @param amount The amount of tokens to supply (in the token's native decimals).
    /// @param onBehalf The address that will be credited with the supplied position.
    /// @param data Arbitrary callback data forwarded to the Morpho supply callback (pass empty
    ///        bytes if no callback is needed).
    function supply(
        address asset,
        uint256 amount,
        address onBehalf,
        bytes calldata data
    ) external;

    /// @notice Borrows an asset from a Morpho V2 market on behalf of a specified address.
    /// @param asset The address of the ERC-20 token to borrow.
    /// @param amount The amount of tokens to borrow (in the token's native decimals).
    /// @param onBehalf The address whose collateral backs the borrow.
    /// @param receiver The address that will receive the borrowed tokens.
    function borrow(
        address asset,
        uint256 amount,
        address onBehalf,
        address receiver
    ) external;

    /// @notice Repays a debt in a Morpho V2 market on behalf of a specified address.
    /// @param asset The address of the ERC-20 token to repay.
    /// @param amount The amount of tokens to repay (in the token's native decimals).
    /// @param onBehalf The address whose debt is being repaid.
    /// @param data Arbitrary callback data forwarded to the Morpho repay callback (pass empty
    ///        bytes if no callback is needed).
    function repay(
        address asset,
        uint256 amount,
        address onBehalf,
        bytes calldata data
    ) external;

    /// @notice Withdraws a previously supplied asset from a Morpho V2 market.
    /// @param asset The address of the ERC-20 token to withdraw.
    /// @param amount The amount of tokens to withdraw (in the token's native decimals).
    /// @param onBehalf The address whose supply position is being drawn from.
    /// @param receiver The address that will receive the withdrawn tokens.
    function withdraw(
        address asset,
        uint256 amount,
        address onBehalf,
        address receiver
    ) external;

    /// @notice Liquidates an under-collateralised borrower in a Morpho V2 market.
    /// @param borrower The address of the position being liquidated.
    /// @param collateralAsset The address of the collateral token to seize.
    /// @param debtAsset The address of the debt token being repaid.
    /// @param debtAmount The amount of debt to repay on behalf of the borrower.
    /// @return collateralSeized The amount of collateral tokens seized by the liquidator.
    function liquidate(
        address borrower,
        address collateralAsset,
        address debtAsset,
        uint256 debtAmount
    ) external returns (uint256 collateralSeized);
}
