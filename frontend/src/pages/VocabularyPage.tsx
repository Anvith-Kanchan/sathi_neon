import React, { useMemo, useState } from 'react';
import { CORE_VOCABULARY } from '../data/vocabulary';

export const VocabularyPage: React.FC = () => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('ALL');

  const categories = useMemo(
    () => ['ALL', ...Array.from(new Set(CORE_VOCABULARY.map((v) => v.category)))],
    [],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CORE_VOCABULARY.filter((item) => {
      if (category !== 'ALL' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.gloss.toLowerCase().includes(q) ||
        item.englishLabel.toLowerCase().includes(q) ||
        item.briefDescription.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <div>
      <section className="panel">
        <h2 className="panel-title">Supported Isolated ASL Vocabulary (20 Core Signs)</h2>
        <p style={{ margin: '6px 0 12px', color: 'var(--ink-secondary)', fontSize: '0.92rem' }}>
          ClearSign v1.0 is explicitly scoped to 20 high-utility isolated ASL signs aligned with official
          Microsoft Research ASL Citizen glosses. Signs outside this list are expected to trigger the
          uncertainty abstention gate rather than produce overconfident wrong guesses.
        </p>

        <div className="controls-row" style={{ marginTop: 0 }}>
          <label htmlFor="vocab-search" className="sr-only">
            Search vocabulary
          </label>
          <input
            id="vocab-search"
            type="search"
            className="input-field"
            style={{ minWidth: '240px', flex: 1 }}
            placeholder="Filter by gloss, English label, or description…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            aria-label="Filter by category"
            className="select-field"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'ALL' ? 'All Categories (20)' : cat}
              </option>
            ))}
          </select>
        </div>
      </section>

      <div className="vocab-grid" style={{ marginTop: '14px' }}>
        {filtered.map((item) => (
          <article key={item.gloss} className="vocab-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{item.englishLabel}</h3>
              <code style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent-primary)' }}>
                {item.gloss}
              </code>
            </div>
            <div style={{ marginTop: '6px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              <span className="status-pill">{item.category}</span>
              <span className="status-pill">{item.handednessType}</span>
            </div>
            <p style={{ margin: '10px 0 6px', fontSize: '0.88rem' }}>{item.briefDescription}</p>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
              Location: <strong>{item.primaryLocation}</strong> · Motion: <strong>{item.motionType}</strong>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
