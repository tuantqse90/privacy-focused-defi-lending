import { vi } from 'vitest';

// Default mock for @privacy-defi/sdk
vi.mock('@privacy-defi/sdk', () => ({
  PrivacyClient: class {
    async connect() {}
    get isConnected() { return true; }
    getNotes() { return []; }
    async deposit() { return { txHash: '0xmock', newNote: {} }; }
    async borrow() { return { txHash: '0xmock', newNote: {}, nullifiedCommitment: '0x0' }; }
    async repay() { return { txHash: '0xmock', newNote: {}, nullifiedCommitment: '0x0' }; }
    async withdraw() { return { txHash: '0xmock', nullifiedCommitment: '0x0' }; }
  },
  MerkleTreeClient: class {
    async getLeafCount() { return 0; }
  },
  NoteStatus: { Active: 'active', Spent: 'spent', Pending: 'pending' },
  computeHealthFactor: (c: bigint, pc: bigint, d: bigint, pd: bigint, lt: bigint) => {
    if (d === 0n) return { numerator: 0n, denominator: 0n, healthFactor: Infinity, isHealthy: true };
    const num = c * pc * lt;
    const den = d * pd * 1000000000000000000n;
    const hf = Number((num * 10000n) / den) / 10000;
    return { numerator: num, denominator: den, healthFactor: hf, isHealthy: num >= den };
  },
}));
