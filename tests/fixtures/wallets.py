"""Anvil default accounts for E2E testing.

Anvil spawns 10 pre-funded accounts (10_000 ETH each).
We assign roles by index:
  0 = deployer / owner
  1 = relayer operator
  2 = alice (primary user)
  3 = bob (secondary user)
  4 = charlie (concurrent test user)
  5-9 = extra users for multi-user tests
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class AnvilAccount:
    address: str
    private_key: str


# Anvil deterministic accounts (mnemonic: "test test test test test test test test test test test junk")
ANVIL_ACCOUNTS: list[AnvilAccount] = [
    AnvilAccount(
        address="0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
        private_key="0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
    ),
    AnvilAccount(
        address="0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
        private_key="0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
    ),
    AnvilAccount(
        address="0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
        private_key="0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
    ),
    AnvilAccount(
        address="0x90F79bf6EB2c4f870365E785982E1f101E93b906",
        private_key="0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6",
    ),
    AnvilAccount(
        address="0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65",
        private_key="0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a",
    ),
    AnvilAccount(
        address="0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc",
        private_key="0x8b3a350cf5c34c9194ca85829a2df0ec3153be0318b5e2d3348e872092edffba",
    ),
    AnvilAccount(
        address="0x976EA74026E726554dB657fA54763abd0C3a0aa9",
        private_key="0x92db14e403b83dfe3df233f83dfa3a0d7096f21ca9b0d6d6b8d88b2b4ec1564e",
    ),
    AnvilAccount(
        address="0x14dC79964da2C08daa4968307116dcaF3Ef7c98D",
        private_key="0x4bbbf85ce3377467afe5d46f804f221813b2bb87f24d81f60f1fcdbf7cbf4356",
    ),
    AnvilAccount(
        address="0x23618e81E3f5cdF7f54C3d65f7FBc0aBf5B21E8f",
        private_key="0xdbda1821b80551c9d65939329250298aa3472ba22feea921c0cf5d620ea67b97",
    ),
    AnvilAccount(
        address="0xa0Ee7A142d267C1f36714E4a8F75612F20a79720",
        private_key="0x2a871d0798f97d79848a013d4936a73bf4cc922c825d33c1cf7073dff6d409c6",
    ),
]

# Named aliases
DEPLOYER = ANVIL_ACCOUNTS[0]
RELAYER_OPERATOR = ANVIL_ACCOUNTS[1]
ALICE = ANVIL_ACCOUNTS[2]
BOB = ANVIL_ACCOUNTS[3]
CHARLIE = ANVIL_ACCOUNTS[4]
