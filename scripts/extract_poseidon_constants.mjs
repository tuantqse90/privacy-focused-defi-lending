/**
 * Extract Poseidon constants from circomlibjs.
 * Outputs round constants (C) and MDS matrix (M) for state widths t=2,3,4,8.
 * Also generates the Solidity PoseidonT3 contract using circomlibjs's built-in generator.
 */
import { readFileSync } from 'fs';
import { writeFileSync } from 'fs';

// Load constants
const consts = JSON.parse(readFileSync('node_modules/circomlibjs/src/poseidon_constants.json', 'utf8'));

// Explore structure
console.log('C length:', consts.C.length);
console.log('M length:', consts.M.length);

// C and M are indexed by t-2 (i.e., C[0] is for t=2, C[1] for t=3, etc.)
for (let t = 2; t <= 17; t++) {
  const idx = t - 2;
  if (consts.C[idx]) {
    console.log(`t=${t}: C has ${consts.C[idx].length} constants, M is ${consts.M[idx].length}x${consts.M[idx][0].length}`);
  }
}

// Extract for our needed widths
const widths = [2, 3, 4, 8];
const result = {};

for (const t of widths) {
  const idx = t - 2;
  const C = consts.C[idx];
  const M = consts.M[idx];

  // Convert to hex
  const C_hex = C.map(c => '0x' + BigInt(c).toString(16).padStart(64, '0'));
  const M_hex = M.map(row => row.map(v => '0x' + BigInt(v).toString(16).padStart(64, '0')));

  // Determine RF and RP
  // t=2: RF=8, RP=56; t=3: RF=8, RP=57; t=4: RF=8, RP=56; t=8: RF=8, RP=57
  const RF = 8;
  // Total constants = t * (RF + RP) for the standard (non-optimized) version
  // So RP = C.length / t - RF
  const RP = C.length / t - RF;

  result[`t${t}`] = {
    t,
    RF,
    RP,
    totalRounds: RF + RP,
    C_length: C.length,
    C: C_hex,
    M: M_hex,
  };

  console.log(`t=${t}: RF=${RF}, RP=${RP}, total constants=${C.length}`);
}

// Write as JSON
writeFileSync('scripts/poseidon_constants_extracted.json', JSON.stringify(result, null, 2));
console.log('\nWritten to scripts/poseidon_constants_extracted.json');

// Also specifically output the t=3 MDS matrix for use in Solidity
console.log('\n=== t=3 MDS Matrix (for Solidity PoseidonT3) ===');
for (let i = 0; i < 3; i++) {
  for (let j = 0; j < 3; j++) {
    console.log(`M[${i}][${j}] = ${result.t3.M[i][j]}`);
  }
}
console.log(`\nt=3 round constants: ${result.t3.C.length} values`);
console.log(`First 3: ${result.t3.C.slice(0, 3).join(', ')}`);
