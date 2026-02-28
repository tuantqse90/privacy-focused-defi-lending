# Security Policy

## Supported Versions

| Version | Supported |
|---------|-----------|
| mainnet (latest) | Yes |
| testnet | Best effort |

## Reporting a Vulnerability

If you discover a security vulnerability in ShadowLend, please report it responsibly.

### Process

1. **DO NOT** open a public GitHub issue for security vulnerabilities.
2. Email your findings to the project maintainers with the subject line: `[SECURITY] ShadowLend Vulnerability Report`.
3. Include:
   - Description of the vulnerability
   - Steps to reproduce
   - Potential impact assessment
   - Suggested fix (if any)
4. You will receive an acknowledgment within 48 hours.
5. We will work with you to understand and address the issue before any public disclosure.

### Scope

The following are in scope for security reports:

- **Smart contracts** (`contracts/src/`) — PrivacyVault, PositionManager, ZKVerifier, Relayer, adapters
- **ZK circuits** (`circuits/`) — deposit, borrow, repay, withdraw, liquidate
- **Backend services** (`services/`) — relayer, indexer, liquidation bot
- **TypeScript SDK** (`packages/`) — cryptographic operations, key management, proof generation
- **View key system** — key derivation, encryption/decryption, delegation

### Out of Scope

- Third-party dependencies (report to the upstream project)
- Issues in test/development configurations
- Social engineering attacks
- Denial of service (unless protocol-level)

### Disclosure Timeline

- **Day 0**: Report received, acknowledgment sent
- **Day 1-7**: Triage and initial assessment
- **Day 7-30**: Fix development and internal review
- **Day 30-45**: Coordinated disclosure (if applicable)

### Bug Bounty

We do not currently have a formal bug bounty program. Critical vulnerability reporters will be credited in our security advisories.

## Security Considerations

This protocol handles private financial transactions using zero-knowledge proofs. Key security properties:

- **Non-custodial**: User funds are controlled solely by their secret keys
- **ZK privacy**: Transaction details are hidden via Ultraplonk proofs on BN254
- **Nullifier-based**: Double-spend prevention via on-chain nullifier tracking
- **View keys**: Optional compliance disclosure (Ed25519 + ChaCha20-Poly1305)

See `docs/THREAT_MODEL.md` for a comprehensive threat analysis.
