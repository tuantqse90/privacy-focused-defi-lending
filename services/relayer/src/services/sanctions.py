"""Sanctions screening service — blocklist or external API check."""

import structlog

logger = structlog.get_logger()


class SanctionsScreener:
    """Screens addresses against a sanctions blocklist or external API.

    Modes:
        - "disabled": all addresses pass (default)
        - "blocklist": checks against an in-memory set of addresses
        - "api": placeholder for Chainalysis API integration
    """

    VALID_MODES = {"disabled", "blocklist", "api"}

    def __init__(self, mode: str = "disabled", blocklist: set[str] | None = None) -> None:
        if mode not in self.VALID_MODES:
            raise ValueError(f"Invalid sanctions mode: {mode}. Must be one of {self.VALID_MODES}")
        self.mode = mode
        self.blocklist: set[str] = blocklist or set()

    def check(self, address: str) -> bool:
        """Return True if the address is sanctioned (should be blocked).

        SECURITY: Never log the full address — only a truncated prefix.
        """
        if self.mode == "disabled":
            return False

        if self.mode == "blocklist":
            sanctioned = address.lower() in self.blocklist
            if sanctioned:
                logger.warning(
                    "sanctions_hit",
                    address_prefix=address[:10],
                    mode=self.mode,
                )
            return sanctioned

        if self.mode == "api":
            raise NotImplementedError(
                "Chainalysis API integration not yet implemented. "
                "Set RELAYER_SANCTIONS_MODE=blocklist or disabled."
            )

        return False
