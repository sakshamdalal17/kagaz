import { Link } from 'react-router-dom';
import { Heart, Trash2 } from 'lucide-react';
import type { DocMeta } from '../types';
import { Cover } from './Cover';
import { cx, KIND_LABEL } from '../lib/utils';

interface DocCardProps {
  doc: DocMeta;
  onToggleFavorite: (doc: DocMeta) => void;
  onDelete: (doc: DocMeta) => void;
}

export function DocCard({ doc, onToggleFavorite, onDelete }: DocCardProps) {
  const pct = Math.round(Math.max(0, Math.min(1, doc.progress || 0)) * 100);
  const sub =
    doc.author ||
    (doc.format === 'pdf'
      ? `${doc.totalPages || 0} pages · PDF`
      : doc.kind === 'image'
        ? 'Image page'
        : doc.kind === 'note'
          ? 'Pasted page'
          : 'On your shelf');

  return (
    <article className="doc-card">
      <div className="doc-cover-wrap">
        <Link to={`/read/${doc.id}`} className="doc-cover-link" aria-label={`Read ${doc.title}`}>
          <Cover doc={doc} size="md" />
        </Link>
        {doc.isDemo && <span className="doc-demo-tag">Sample</span>}
        <div className="doc-card-tools">
          <button
            type="button"
            className={cx('cover-tool', doc.favorite && 'is-fav')}
            onClick={() => onToggleFavorite(doc)}
            aria-label={doc.favorite ? `Remove ${doc.title} from favourites` : `Add ${doc.title} to favourites`}
            title={doc.favorite ? 'Remove from favourites' : 'Add to favourites'}
          >
            <Heart size={15} fill={doc.favorite ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            className="cover-tool"
            onClick={() => onDelete(doc)}
            aria-label={`Remove ${doc.title}`}
            title="Remove from library"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>
      <div className="doc-meta">
        <div className="doc-meta-top">
          <span className={`kind-chip kind-${doc.kind}`}>{KIND_LABEL[doc.kind]}</span>
          <span className="doc-progress-label">{pct > 0 ? `${pct}%` : 'New'}</span>
        </div>
        <Link to={`/read/${doc.id}`} className="doc-title">
          {doc.title}
        </Link>
        <p className="doc-author">{sub}</p>
        <div className="doc-progress" aria-hidden="true">
          <span style={{ width: `${Math.max(pct, 0)}%` }} />
        </div>
      </div>
    </article>
  );
}
