import { type Project, type Step, title, dispatchModes } from './model.ts'
import { edgeLabel, typeName } from './state.ts'
import { joinText, policyText } from './controls.ts'
import { t } from './i18n.ts'

type Item = { summary: string; details?: string[] }
export function reviewItems(before: Project, after: Project) {
  const items: Item[] = []
  const label = (p: Project, id: string) => {
    const n = p.nodes.find((n) => n.id === id)
    return n ? title(n.data) : id
  }
  const different = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b)
  const fields: Partial<Record<keyof Step, string>> = {
    note: t('说明内容'),
    remark: t('节点备注'),
    model: t('模型设置'),
    inputs: t('输入'),
    outputs: t('输出'),
    output: t('输出'),
    structured: t('输出格式'),
    failure: t('异常处理'),
    join: t('汇合策略'),
    agentId: 'Agent',
    kind: t('类型'),
    folded: t('折叠状态'),
  }
  const value = (p: Project, data: Step | undefined, k: keyof Step) => {
    if (!data) return '—'
    if (k === 'join' && data.kind === 'join') return joinText(data.join)
    if (k === 'failure' && data.failure) {
      const f = data.failure
      return [
        policyText(f),
        t('间隔 {seconds} 秒', { seconds: f.delay }),
        f.action === 'stop'
          ? t('终止流程')
          : f.action === 'skip'
            ? t('跳过当前步骤')
            : t('失败后转交') + ' ' + label(p, f.target ?? '—'),
      ].join(' · ')
    }
    if (k === 'agentId' && data.agentId) return label(p, data.agentId)
    const v = data[k]
    if (typeof v === 'boolean') return v ? t('开启') : t('关闭')
    return (Array.isArray(v) ? v.join(' · ') : String(v ?? '')) || '—'
  }
  if (before.name !== after.name) items.push({ summary: before.name + ' → ' + after.name })
  let moved = 0
  for (const n of after.nodes) {
    const old = before.nodes.find((m) => m.id === n.id)
    if (old && different(old.position, n.position)) moved++
    const changed = (Object.keys(fields) as (keyof Step)[]).filter((k) => different(n.data[k], old?.data[k]))
    const details = changed.map(
      (k) => fields[k] + ' · ' + (old ? value(before, old.data, k) + '  →  ' : '') + value(after, n.data, k),
    )
    if (!old) {
      items.push({ summary: '+ ' + t('节点') + ' · ' + title(n.data), details })
      continue
    }
    if (old.data.name !== n.data.name || changed.length)
      items.push({
        summary:
          '~ ' +
          (old.data.name !== n.data.name ? title(old.data) + ' → ' : '') +
          title(n.data) +
          (changed.length ? ' · ' + [...new Set(changed.map((k) => fields[k]))].join(' / ') : ''),
        details,
      })
  }
  for (const n of before.nodes)
    if (!after.nodes.some((m) => m.id === n.id))
      items.push({ summary: '− ' + t('节点') + ' · ' + title(n.data) })
  const links = (p: Project) =>
    p.edges.map((e) => ({
      id: e.id,
      info: [
        label(p, e.source) + ' → ' + label(p, e.target),
        edgeLabel(e.data),
        e.data?.mode && dispatchModes[e.data.mode],
        e.data?.condition,
        e.data?.payload,
      ]
        .filter(Boolean)
        .join(' · '),
      fields: [e.source, e.target, e.data, e.sourceHandle, e.targetHandle],
    }))
  const vars = (p: Project) =>
    (p.variables ?? []).map((v) => ({
      id: v.name,
      info: [t('流程变量'), v.name, typeName(v.type), v.description].filter(Boolean).join(' · '),
      fields: v,
    }))
  for (const entries of [links, vars]) {
    const a = entries(before),
      b = entries(after)
    for (const item of a) if (!b.some((n) => n.id === item.id)) items.push({ summary: '− ' + item.info })
    for (const item of b) {
      const old = a.find((n) => n.id === item.id)
      if (!old) items.push({ summary: '+ ' + item.info })
      else if (different(old.fields, item.fields))
        items.push({ summary: '~ ' + (old.info !== item.info ? old.info + ' ⇒ ' : '') + item.info })
    }
  }
  if (moved) items.push({ summary: t('调整了 {count} 个节点的位置', { count: moved }) })
  return items
}
export const changes = (before: Project, after: Project) =>
  reviewItems(before, after).map((item) => item.summary)
