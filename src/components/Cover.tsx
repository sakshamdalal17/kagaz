import type { CSSProperties } from 'react';
import type { CoverStyle, DocMeta } from '../types';
import { cx } from '../lib/utils';

interface CoverProps {
  doc: Pick<DocMeta, 'title' | 'author' | 'cover' | 'coverThumb' | 'kind'>;
  size?: 'sm' | 'md' | 'lg' | 'hero';
  className?: string;
}

function GeneratedArt({ style }: { style: CoverStyle }) {
  if (style === 'ledger') return null;
  return (
    <svg className="cover-art" viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {style === 'forest' && (
        <>
          <circle cx="228" cy="94" r="52" fill="#E3B45F" opacity=".92" />
          <circle cx="228" cy="94" r="70" fill="none" stroke="#F3E4C6" strokeOpacity=".28" strokeWidth="1.2" />
          <path d="M-10 352C60 286 112 322 172 270c58-50 104-32 150-80v220H-10Z" fill="#10241C" opacity=".55" />
          <path d="M196 328c-26-58-10-118 34-154M196 328c24-42 42-70 76-86M196 328c-30-22-58-34-92-38" fill="none" stroke="#EEDFC2" strokeWidth="1.5" strokeLinecap="round" opacity=".55" />
          {[0, 1, 2, 3, 4].map((i) => (
            <ellipse key={i} cx={214 + i * 13} cy={260 - i * 19} rx="15" ry="6" fill="#EEDFC2" opacity=".42" transform={`rotate(${-56 + i * 6} ${214 + i * 13} ${260 - i * 19})`} />
          ))}
          {[0, 1, 2].map((i) => (
            <ellipse key={`r${i}`} cx={226 + i * 19} cy={220 - i * 8} rx="14" ry="5.5" fill="#E3B45F" opacity=".55" transform={`rotate(${-14 - i * 8} ${226 + i * 19} ${220 - i * 8})`} />
          ))}
        </>
      )}
      {style === 'terracotta' && (
        <>
          <path d="M150 382V226" stroke="#F6E7CD" strokeWidth="2" opacity=".5" />
          <path d="M40 382V292c0-66 50-116 110-116s110 50 110 116v90" fill="none" stroke="#F6E7CD" strokeWidth="1.4" opacity=".45" />
          <circle cx="150" cy="170" r="46" fill="#F2CE8B" opacity=".9" />
          <path d="M30 60h44M30 72h28" stroke="#F6E7CD" strokeWidth="1.4" opacity=".5" />
          <path d="M250 330c-22-30-24-66-4-96M246 300c16-10 26-24 30-42M246 326c-14-3-26-10-36-22" fill="none" stroke="#F6E7CD" strokeWidth="1.4" opacity=".55" strokeLinecap="round" />
        </>
      )}
      {style === 'midnight' && (
        <>
          <circle cx="214" cy="86" r="34" fill="#E9C77B" />
          <circle cx="228" cy="76" r="32" fill="#101a2e" />
          {[
            [52, 76, 2.2], [92, 48, 1.5], [140, 92, 1.8], [262, 142, 1.7], [64, 168, 1.4], [252, 190, 1.2], [104, 128, 1.1], [40, 230, 1.4], [270, 232, 1.5],
          ].map(([x, y, r], i) => (
            <circle key={i} cx={x} cy={y} r={r} fill="#F3E4C6" opacity=".75" />
          ))}
          <path d="M0 360c42-26 68-16 102 4s68 18 100-2 60-24 98-4v52H0Z" fill="#0a111f" opacity=".65" />
          <path d="M40 300c30-40 62-40 92-8 26-30 64-34 92-4" fill="none" stroke="#E9C77B" strokeWidth="1.2" opacity=".45" />
        </>
      )}
      {style === 'mustard' && (
        <>
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => (
            <line key={i} x1="0" x2="300" y1={150 + i * 22} y2={150 + i * 22} stroke="#5E4219" strokeOpacity=".22" strokeWidth="1" />
          ))}
          <line x1="44" x2="44" y1="140" y2="400" stroke="#B2533A" strokeOpacity=".55" strokeWidth="1.2" />
          <circle cx="234" cy="88" r="38" fill="#F5E7C8" opacity=".9" />
          <path d="M234 58v60M204 88h60M213 67l42 42M255 67l-42 42" stroke="#B98022" strokeWidth="2.2" strokeLinecap="round" opacity=".65" />
        </>
      )}
      {style === 'ocean' && (
        <>
          <circle cx="222" cy="86" r="30" fill="#F1DFC0" opacity=".88" />
          {[0, 1, 2, 3, 4].map((i) => (
            <path key={i} d={`M-20 ${256 + i * 26}c50-24 84 24 140 0s94 24 150 0 84 18 120-2`} fill="none" stroke="#D5E6E4" strokeWidth="1.6" opacity={0.5 - i * 0.06} />
          ))}
          <path d="M170 254c4-42 22-72 50-92M170 254c18-14 40-22 66-20M170 254c-14-26-20-48-18-72" fill="none" stroke="#D5E6E4" strokeWidth="1.4" opacity=".6" strokeLinecap="round" />
        </>
      )}
      {style === 'rose' && (
        <>
          <circle cx="232" cy="84" r="44" fill="#F4DDD5" opacity=".25" />
          <circle cx="232" cy="84" r="60" fill="none" stroke="#F4DDD5" strokeOpacity=".28" strokeWidth="1.2" />
          <path d="M150 400c-6-76 22-132 80-176M150 400c38-40 60-86 66-138M150 400c-34-34-58-72-70-116" fill="none" stroke="#F4DDD5" strokeWidth="1.5" opacity=".55" strokeLinecap="round" />
          {[0, 1, 2, 3].map((i) => (
            <ellipse key={i} cx={198 + i * 16} cy={268 - i * 28} rx="16" ry="7" fill="#F4DDD5" opacity=".35" transform={`rotate(${-40 + i * 8} ${198 + i * 16} ${268 - i * 28})`} />
          ))}
        </>
      )}
      {style === 'moss' && (
        <>
          <circle cx="86" cy="92" r="42" fill="#E9C77B" opacity=".86" />
          <path d="M60 400c22-80 76-132 154-166M110 320c-26-12-44-30-56-54M152 260c26-6 48-18 66-38M88 356c-34 4-58-2-80-18" fill="none" stroke="#F1DFC0" strokeWidth="1.5" opacity=".55" strokeLinecap="round" />
          {[0, 1, 2, 3, 4].map((i) => (
            <ellipse key={i} cx={170 + i * 13} cy={274 - i * 22} rx="17" ry="6.5" fill="#F1DFC0" opacity=".42" transform={`rotate(${-42 + i * 5} ${170 + i * 13} ${274 - i * 22})`} />
          ))}
          {[0, 1, 2].map((i) => (
            <ellipse key={`l${i}`} cx={104 + i * 4} cy={346 - i * 28} rx="16" ry="6" fill="#E9C77B" opacity=".46" transform={`rotate(${-72 - i * 8} ${104 + i * 4} ${346 - i * 28})`} />
          ))}
        </>
      )}
    </svg>
  );
}

export function Cover({ doc, size = 'md', className }: CoverProps) {
  const style = { '--cover-tilt': `${(doc.title.length % 5) - 2}deg` } as CSSProperties;
  const hasThumb = !!doc.coverThumb;

  if (doc.cover === 'ledger' && !hasThumb) {
    const date = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    return (
      <div className={cx('cover', 'cover-ledger', `cover-${size}`, className)} style={style}>
        <div className="cover-spine" />
        <div className="ledger-top">
          <span>VOL. XII</span>
          <span>{date.toUpperCase()}</span>
          <span>NO. 34</span>
        </div>
        <h3 className="ledger-masthead">{doc.title}</h3>
        <div className="ledger-rule" />
        <p className="ledger-splash">
          {doc.author ? `${doc.author} on the quiet corners of city life` : 'Stories from the quiet corners of city life'}
        </p>
        <div className="ledger-rule thin" />
        <div className="ledger-cols">
          <div>
            <span className="ledger-kicker">CITY &amp; CULTURE</span>
            <b>The Slow Return of the Neighborhood Library</b>
            <i />
            <i />
            <i className="short" />
          </div>
          <div>
            <span className="ledger-kicker">THE HOME PAGE</span>
            <b>Why We Still Keep Paper Diaries</b>
            <i />
            <i />
            <i className="short" />
          </div>
          <div>
            <span className="ledger-kicker">NEIGHBORHOODS</span>
            <b>A Walk Through the Old Market</b>
            <i />
            <i />
            <i className="short" />
          </div>
        </div>
        <div className="ledger-bottom-rule" />
        <span className="ledger-foot">A WEEKEND READ  ·  KAGAZ EDITION</span>
      </div>
    );
  }

  return (
    <div className={cx('cover', `cover-${doc.cover}`, `cover-${size}`, hasThumb && 'cover-photo', className)} style={style}>
      {hasThumb ? (
        <img className="cover-thumb" src={doc.coverThumb} alt="" draggable={false} />
      ) : (
        <>
          <GeneratedArt style={doc.cover} />
          <div className="cover-frame" />
          <div className="cover-copy">
            <span className="cover-eyebrow">KAGAZ EDITION</span>
            <h3 className="cover-title">{doc.title}</h3>
            {doc.author && <span className="cover-author">{doc.author}</span>}
          </div>
        </>
      )}
      <div className="cover-spine" />
      <div className="cover-sheen" />
    </div>
  );
}
