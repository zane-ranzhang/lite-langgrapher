import { useState } from 'react'
import { ChevronDown, ShieldAlert } from 'lucide-react'
import { t } from './i18n.ts'
import { title, type Block, type Step } from './graph.ts'
import { policyText, type Failure, type Join } from './controls.ts'
function NumberField({
  label,
  value,
  change,
  min = 1,
  max = 86400,
}: {
  label: string
  value: number
  change: (n: number) => void
  min?: number
  max?: number
}) {
  const [draft, setDraft] = useState<string>()
  return (
    <label className="field">
      {label}
      <input
        type="number"
        min={min}
        max={max}
        value={draft ?? value}
        onChange={(e) => {
          const s = e.target.value
          setDraft(s)
          if (s && Number.isInteger(+s) && +s >= min && +s <= max) change(+s)
        }}
        onBlur={() => setDraft(undefined)}
      />
    </label>
  )
}
export function JoinPanel({ data, edit }: { data: Step; edit: (data: Partial<Step>) => void }) {
  const join = data.join ?? { mode: 'all' }
  const change = (v: Partial<Join>) => edit({ join: { ...join, ...v } })
  return (
    <div className="control-box">
      <label className="field">
        {t('汇合策略')}
        <select
          value={join.mode}
          onChange={(e) => {
            const mode = e.target.value as Join['mode']
            change({
              mode,
              ...(mode === 'count'
                ? { count: join.count ?? 2 }
                : mode === 'timeout'
                  ? { timeout: join.timeout ?? 30 }
                  : {}),
            })
          }}
        >
          <option value="all">{t('等待全部完成')}</option>
          <option value="any">{t('任一完成')}</option>
          <option value="count">{t('指定数量完成')}</option>
          <option value="timeout">{t('超时后使用已有结果')}</option>
        </select>
      </label>
      {join.mode === 'count' && (
        <NumberField
          label={t('完成路径数')}
          max={10000}
          value={join.count!}
          change={(count) => change({ count })}
        />
      )}
      {join.mode === 'timeout' && (
        <NumberField
          label={t('等待上限（秒）')}
          value={join.timeout!}
          change={(timeout) => change({ timeout })}
        />
      )}
      <p className="note">{t('达到汇合条件后继续一次，迟到的结果不会重复触发后续步骤。')}</p>
    </div>
  )
}
export function FailurePanel({
  data,
  targets,
  edit,
}: {
  data: Step
  targets: Block[]
  edit: (data: Partial<Step>) => void
}) {
  const [open, setOpen] = useState(false)
  const f = data.failure
  const change = (patch: Partial<Failure>) =>
    edit({ failure: { timeout: 30, retries: 0, delay: 2, action: 'stop', ...f, ...patch } })
  return (
    <div className="io-section failure-panel">
      <button className="policy-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <ChevronDown size={15} />
        {t('异常处理')}
        <span>{f ? policyText(f) : t('默认')}</span>
      </button>
      {open && (
        <div className="io-body">
          <label className="enable-policy">
            <ShieldAlert size={15} />
            {t('自定义异常处理')}
            <input
              type="checkbox"
              checked={!!f}
              onChange={(e) => (e.target.checked ? change({}) : edit({ failure: undefined }))}
            />
          </label>
          {f && (
            <>
              <NumberField
                label={t('单次超时（秒）')}
                value={f.timeout}
                change={(timeout) => change({ timeout })}
              />
              <div className="retry-fields">
                <NumberField
                  label={t('失败重试次数')}
                  value={f.retries}
                  min={0}
                  max={100}
                  change={(retries) => change({ retries })}
                />
                <NumberField
                  label={t('重试间隔（秒）')}
                  value={f.delay}
                  min={0}
                  change={(delay) => change({ delay })}
                />
              </div>
              <label className="field">
                {t('最终失败后')}
                <select
                  value={f.action}
                  onChange={(e) => change({ action: e.target.value as Failure['action'], target: undefined })}
                >
                  <option value="stop">{t('终止流程')}</option>
                  <option value="skip">{t('跳过当前步骤')}</option>
                  <option value="redirect">{t('进入指定节点')}</option>
                </select>
              </label>
              {f.action === 'redirect' && (
                <label className="field">
                  {t('异常处理节点')}
                  <select value={f.target ?? ''} onChange={(e) => change({ target: e.target.value })}>
                    <option value="" disabled>
                      {t('选择节点')}
                    </option>
                    {targets.map((n) => (
                      <option key={n.id} value={n.id}>
                        {title(n.data)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <p className="note">
                {t('配置用于流程设计和伪代码。重试有副作用的工具前，请确保重复调用不会重复执行操作。')}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  )
}
