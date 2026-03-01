import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { FileText, ArrowLeft } from 'lucide-react';

import whitepaperMd from '../../../docs/WHITEPAPER.md?raw';
import technicalSpecMd from '../../../docs/TECHNICAL_SPEC.md?raw';
import sdkDocsMd from '../../../docs/SDK_DOCS.md?raw';
import tutorialEnMd from '../../../docs/TUTORIAL_EN.md?raw';
import tutorialViMd from '../../../docs/TUTORIAL_VI.md?raw';
import tokenomicsMd from '../../../docs/TOKENOMICS_FEE_MODEL.md?raw';
import threatModelMd from '../../../docs/THREAT_MODEL.md?raw';
import complianceMd from '../../../docs/COMPLIANCE_LEGAL_FRAMEWORK.md?raw';
import tutorialThMd from '../../../docs/TUTORIAL_TH.md?raw';
import tutorialKoMd from '../../../docs/TUTORIAL_KO.md?raw';
import tutorialZhMd from '../../../docs/TUTORIAL_ZH.md?raw';
import tutorialJaMd from '../../../docs/TUTORIAL_JA.md?raw';

interface DocEntry {
  id: string;
  title: string;
  description: string;
  content: string;
}

const DOCS: DocEntry[] = [
  { id: 'whitepaper', title: 'Whitepaper', description: 'ShadowLend protocol overview for investors and researchers', content: whitepaperMd },
  { id: 'technical-spec', title: 'Technical Spec', description: 'Full system architecture, contract specs, circuit specs, API reference', content: technicalSpecMd },
  { id: 'sdk-docs', title: 'SDK Reference', description: 'TypeScript SDK classes, methods, cookbook examples, React hooks', content: sdkDocsMd },
  { id: 'tutorial-en', title: 'Tutorial (EN)', description: 'Step-by-step guide to using ShadowLend', content: tutorialEnMd },
  { id: 'tutorial-vi', title: 'Hướng dẫn (VI)', description: 'Hướng dẫn sử dụng ShadowLend bằng tiếng Việt', content: tutorialViMd },
  { id: 'tutorial-th', title: 'คู่มือ (TH)', description: 'คู่มือการใช้งาน ShadowLend ภาษาไทย', content: tutorialThMd },
  { id: 'tutorial-ko', title: '가이드 (KO)', description: 'ShadowLend 사용 가이드 한국어', content: tutorialKoMd },
  { id: 'tutorial-zh', title: '指南 (ZH)', description: 'ShadowLend 使用指南 中文', content: tutorialZhMd },
  { id: 'tutorial-ja', title: 'ガイド (JA)', description: 'ShadowLend ユーザーガイド 日本語', content: tutorialJaMd },
  { id: 'tokenomics', title: 'Tokenomics', description: 'Fee architecture, relayer economics, liquidation incentives', content: tokenomicsMd },
  { id: 'threat-model', title: 'Threat Model', description: 'Adversary profiles, privacy analysis, incident response', content: threatModelMd },
  { id: 'compliance', title: 'Compliance', description: 'View keys, sanctions screening, KYC tiers, GDPR, regulatory analysis', content: complianceMd },
];

export function DocsPage() {
  const [selectedDoc, setSelectedDoc] = useState<string | null>(null);

  const doc = selectedDoc ? DOCS.find((d) => d.id === selectedDoc) : null;

  if (doc) {
    return (
      <div data-testid="docs-content">
        <button
          onClick={() => setSelectedDoc(null)}
          className="flex items-center gap-2 mb-6 text-sm text-monad-muted hover:text-monad-text transition-colors"
          data-testid="docs-back"
        >
          <ArrowLeft size={16} />
          <span>Back to docs</span>
        </button>

        <div className="prose prose-invert max-w-none
          [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:text-monad-text [&_h1]:mb-4 [&_h1]:mt-8 [&_h1]:first:mt-0
          [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-monad-text [&_h2]:mb-3 [&_h2]:mt-6 [&_h2]:pb-2 [&_h2]:border-b [&_h2]:border-monad-border
          [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-monad-text [&_h3]:mb-2 [&_h3]:mt-5
          [&_h4]:text-base [&_h4]:font-semibold [&_h4]:text-monad-text [&_h4]:mb-2 [&_h4]:mt-4
          [&_p]:text-monad-muted [&_p]:mb-3 [&_p]:leading-relaxed
          [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-3 [&_ul]:text-monad-muted
          [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-3 [&_ol]:text-monad-muted
          [&_li]:mb-1
          [&_a]:text-monad-purple [&_a]:underline [&_a]:hover:text-monad-cyan
          [&_code]:bg-monad-surface [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-sm [&_code]:text-monad-cyan [&_code]:font-mono
          [&_pre]:bg-monad-surface [&_pre]:border [&_pre]:border-monad-border [&_pre]:rounded-lg [&_pre]:p-4 [&_pre]:mb-4 [&_pre]:overflow-x-auto
          [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-monad-muted
          [&_table]:w-full [&_table]:mb-4 [&_table]:border-collapse
          [&_th]:bg-monad-surface [&_th]:border [&_th]:border-monad-border [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:text-sm [&_th]:font-semibold [&_th]:text-monad-text
          [&_td]:border [&_td]:border-monad-border [&_td]:px-3 [&_td]:py-2 [&_td]:text-sm [&_td]:text-monad-muted
          [&_blockquote]:border-l-4 [&_blockquote]:border-monad-purple [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-monad-muted [&_blockquote]:mb-3
          [&_hr]:border-monad-border [&_hr]:my-6
          [&_strong]:text-monad-text [&_strong]:font-semibold
          [&_img]:max-w-full [&_img]:rounded-lg
        ">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{doc.content}</ReactMarkdown>
        </div>
      </div>
    );
  }

  return (
    <div data-testid="docs-list">
      <h1 className="text-2xl font-bold text-monad-text mb-2">Documentation</h1>
      <p className="text-monad-muted mb-6">Protocol documentation, specs, and guides.</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {DOCS.map((d) => (
          <button
            key={d.id}
            onClick={() => setSelectedDoc(d.id)}
            className="flex flex-col items-start gap-3 p-4 rounded-xl bg-monad-surface/60 border border-monad-border hover:border-monad-purple/50 hover:bg-monad-surface transition-all text-left group"
            data-testid={`doc-card-${d.id}`}
          >
            <div className="p-2 rounded-lg bg-monad-purple/10 text-monad-purple group-hover:bg-monad-purple/20 transition-colors">
              <FileText size={20} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-monad-text mb-1">{d.title}</h3>
              <p className="text-xs text-monad-muted leading-relaxed">{d.description}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
