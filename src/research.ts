import { layoutFlow, block, link, size, type Project, type Kind, type Step } from './graph.ts'
import { type Rule } from './state.ts'
import { t } from './i18n.ts'

// A small end-to-end example of structured output, routing, and a bounded loop.
export function researchExample(): Project {
  const criteria = t('准出条件'),
    findings = t('调研资料'),
    rounds = t('调研轮次'),
    done = t('调研完成'),
    gaps = t('待补充信息')
  const node = (
    id: string,
    kind: Kind,
    x: number,
    y: number,
    name: string,
    note: string,
    io: Partial<Step> = {},
  ) => {
    const n = block(id, kind, { x: x - size(kind, name).width / 2, y }, name, note)
    return { ...n, data: { ...n.data, ...io } }
  }
  const route = (to: string, rule: Rule) => ({ ...link('decision', to), data: { caption: '', rule } })
  return {
    name: t('调研与准出判断'),
    variables: [
      { name: criteria, type: 'text', description: t('例如，覆盖五家竞品的定价、功能和来源。') },
      { name: findings, type: 'text' },
      { name: rounds, type: 'number' },
      { name: done, type: 'boolean' },
      { name: gaps, type: 'list' },
    ],
    nodes: [
      node('start', 'start', 0, 0, t('开始'), t('提供调研主题和准出条件。'), { outputs: [criteria] }),
      node('search', 'tool', 0, 108, t('搜索调研资料'), t('根据用户的调研主题搜索资料，保留来源。'), {
        output: findings,
      }),
      node('count', 'custom', 0, 252, t('记录调研轮次'), t('每轮将调研轮次加一，初始值为零。'), {
        output: rounds,
      }),
      node(
        'assess',
        'llm',
        0,
        396,
        t('评估调研结果'),
        t('逐项核对以下要求，全部满足才算完成。列出缺失信息。') +
          '\n{{' +
          criteria +
          '}}\n{{' +
          findings +
          '}}',
        { structured: true, outputs: [done, gaps] },
      ),
      node('decision', 'branch', 0, 546, t('是否达到准出条件'), t('最多调研五轮。')),
      node('report', 'llm', 0, 769, t('生成调研报告'), t('整理结论并列出来源。') + '\n{{' + findings + '}}'),
      node('supplement', 'tool', 430, 769, t('补充调研'), t('根据缺失信息补查，合并已有资料并保留来源。'), {
        inputs: [findings, gaps],
        output: findings,
      }),
      node('review', 'human', -430, 769, t('人工复核'), t('达到轮次上限，请人工确认尚未解决的问题。'), {
        inputs: [findings, gaps],
      }),
      node('end', 'end', 0, 958, t('结束'), t('交付调研报告或人工复核结果。')),
    ],
    edges: [
      link('start', 'search'),
      link('search', 'count'),
      link('count', 'assess'),
      link('assess', 'decision'),
      route('report', { mode: 'all', tests: [{ variable: done, op: 'yes', value: '' }] }),
      route('supplement', {
        mode: 'all',
        tests: [
          { variable: done, op: 'no', value: '' },
          { variable: rounds, op: 'lt', value: '5' },
        ],
      }),
      route('review', { mode: 'default', tests: [] }),
      { ...link('supplement', 'count'), sourceHandle: 'right', targetHandle: 'right' },
      link('review', 'end'),
      link('report', 'end'),
    ],
  }
}
export function parallelExample(): Project {
  const topic = t('调研主题'),
    docs = t('内部资料'),
    web = t('公开资料'),
    report = t('调研报告')
  const node = (kind: Kind, name: string, extra: Partial<Step> = {}) => {
    const n = block(kind, kind, { x: 0, y: 0 }, name)
    return { ...n, data: { ...n.data, ...extra } }
  }
  return layoutFlow({
    name: t('并行调研与汇总'),
    variables: [topic, docs, web, report].map((name) => ({ name, type: 'text' })),
    nodes: [
      node('start', t('开始'), { outputs: [topic] }),
      node('parallel', t('并行分发'), { inputs: [topic] }),
      node('retriever', t('检索内部知识库'), { inputs: [topic], output: docs }),
      node('tool', t('搜索公开资料'), {
        inputs: [topic],
        output: web,
        failure: { timeout: 30, retries: 2, delay: 3, action: 'stop' },
      }),
      node('join', t('结果汇合'), { join: { mode: 'all' }, inputs: [docs, web] }),
      node('llm', t('生成报告'), {
        inputs: [docs, web],
        output: report,
        note: t('对照两个来源，总结结论并标出分歧。'),
      }),
      node('end', t('结束'), { inputs: [report] }),
    ],
    edges: [
      link('start', 'parallel'),
      link('parallel', 'retriever'),
      link('parallel', 'tool'),
      link('retriever', 'join'),
      link('tool', 'join'),
      link('join', 'llm'),
      link('llm', 'end'),
    ],
  })
}
