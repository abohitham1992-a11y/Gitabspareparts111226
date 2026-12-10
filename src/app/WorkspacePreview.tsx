import { ArrowUpRight, Box, CircleCheck, Database, Settings2 } from 'lucide-react';
import type { TranslationKey } from '@/i18n/translations';
import { useI18n } from '@/i18n/useI18n';

type WorkspacePreviewProps = { titleKey: TranslationKey; eyebrowKey?: TranslationKey };

export function WorkspacePreview({ titleKey, eyebrowKey = 'modulePreview' }: WorkspacePreviewProps) {
  const { t } = useI18n();
  return <section className="workspace-preview">
    <div className="preview-heading"><div><span className="section-eyebrow">{t(eyebrowKey)}</span><h1>{t(titleKey)}</h1><p>{t('modulePreviewDescription')}</p></div><span className="preview-status"><CircleCheck size={15} /> {t('readyToConfigure')}</span></div>
    <div className="preview-grid"><div className="preview-card preview-card-large"><div className="preview-icon preview-icon-blue"><Box size={22} /></div><div><span>{t('activeModule')}</span><strong>{t(titleKey)}</strong></div><ArrowUpRight size={19} /></div><div className="preview-card"><div className="preview-icon preview-icon-teal"><Database size={20} /></div><span>{t('comingNext')}</span><strong>{t('comingNextDescription')}</strong></div><div className="preview-card"><div className="preview-icon preview-icon-amber"><Settings2 size={20} /></div><span>{t('systemStatus')}</span><strong>{t('pendingSetup')}</strong></div></div>
  </section>;
}
