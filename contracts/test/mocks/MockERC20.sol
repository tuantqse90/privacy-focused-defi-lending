// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title MockERC20
/// @notice Simple mintable ERC-20 token for testing purposes.
/// @dev Inherits OpenZeppelin ERC20 and exposes an unrestricted mint function.
///      DO NOT use in production -- there is no access control on minting.
contract MockERC20 is ERC20 {
    /// @notice Deploys the MockERC20 token with the given name and symbol.
    /// @param name_ The name of the token (e.g. "Mock USDC").
    /// @param symbol_ The symbol of the token (e.g. "mUSDC").
    constructor(string memory name_, string memory symbol_) ERC20(name_, symbol_) {}

    /// @notice Mints `amount` tokens to the `to` address.
    /// @dev No access control -- intended for testing only.
    /// @param to The address that will receive the minted tokens.
    /// @param amount The number of tokens to mint (in the token's native decimals).
    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}
