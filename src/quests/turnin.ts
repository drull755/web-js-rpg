/** Общие ответы заказчика, когда своей ветки в turnin.ink нет: задания с доски и новые доставки. */
import { t } from '../core/i18n';
import { getQuestState } from './engine';
import { getQuestDef } from './registry';

export function turninFallback(questId: string): string {
  const template = getQuestDef(questId)?.procedural?.template;
  if (template === 'clear') return t('dlg.reply.clear');
  if (template === 'missing') return t(getQuestState(questId)?.outcome === 'alive' ? 'dlg.reply.alive' : 'dlg.reply.dead');
  return t('dlg.giveReply');
}
