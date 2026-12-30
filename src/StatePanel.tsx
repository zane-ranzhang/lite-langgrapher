import { useLayoutEffect, useState, useRef } from 'react'
import {
  Variable as VariableIcon,
  Braces,
  Plus,
  Pencil,
  Trash2,
  ChevronDown,
  X,
  Check,
  ArrowUpRight,
  ArrowDownLeft,
} from 'lucide-react'
import { t } from './i18n.ts'
import { title, type Project, type Step } from './graph.ts'
import {
  renameInPrompt,
  saveVariable,
  types,
  typeName,
  validName,
  usage,
  reads,
  writes,
  inPrompt,
  operators,
  allowed,
  needsValue,
  isExpression,
  type Variable,
  type ValueType,
  type Test,
  type Rule,
} from './state.ts'

type Create = (next: Variable, patch: Partial<Step>) => void
type Shared = { graph: Project; data: Step; edit: (patch: Partial<Step>) => void; create: Create }

function VariableForm({
  graph,
  previous,
  save,
  cancel,
  textOnly = false,
  compact = false,
}: {
  graph: Project
  previous?: Variable
  save: (v: Variable) => void
  cancel: () => void
  textOnly?: boolean
  compact?: boolean
}) {
  const [name, setName] = useState(previous?.name ?? '')
  const [type, setType] = useState<ValueType>(previous?.type ?? 'text')
  const [description, setDescription] = useState(previous?.description ?? '')
  const field = useRef<HTMLInputElement>(null)
  const clean = name.trim()
  const error =
    clean && !validName(clean)
      ? t('使用中英文、数字、空格或下划线，避开系统保留名。')
      : graph.variables?.some((v) => v.name === clean && v.name !== previous?.name)
        ? t('已存在同名变量')
        : previous &&
            previous.name !== clean &&
            graph.nodes.some(
              (n) => n.data.kind === 'llm' && renameInPrompt(n.data.note, previous.name, clean).length > 5000,
            )
          ? t('新名称会让提示词超过 5000 字，请缩短名称。')
          : null
  const refs = previous ? usage(graph, previous.name, true) : null
  const locked = !!(refs?.writers.length || refs?.readers.length)
  useLayoutEffect(() => {
    field.current?.focus()
  }, [])
  return (
    <form
      className={'var-form' + (compact ? ' compact' : '')}
      onSubmit={(e) => {
        e.preventDefault()
        if (clean && !error)
          save({ name: clean, type, ...(description.trim() ? { description: description.trim() } : {}) })
      }}
    >
      <div className="var-form-row">
        <label className="field">
          {t('变量名称')}
          <input
            ref={field}
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('例如，是否完成')}
          />
        </label>
        <label className="field">
          {t('类型')}
          <select
            disabled={locked || textOnly}
            value={type}
            onChange={(e) => setType(e.target.value as ValueType)}
          >
            {types.map((key) => (
              <option key={key} value={key}>
                {typeName(key)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!compact && (
        <label className="field">
          {t('说明（可选）')}
          <input
            maxLength={240}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('描述这个值的业务含义')}
          />
        </label>
      )}
      {locked && <p className="note">{t('重命名会同步更新引用。解除引用后可修改类型。')}</p>}
      {error && (
        <p role="alert" className="var-error">
          {error}
        </p>
      )}
      <div className="var-actions">
        <button type="button" className="btn bare" onClick={cancel}>
          {t('取消')}
        </button>
        <button type="submit" disabled={!clean || !!error} className="btn primary">
          <Check />
          {previous ? t('保存修改') : compact ? t('创建并使用') : t('创建变量')}
        </button>
      </div>
    </form>
  )
}

export function VariablesPanel({
  graph,
  commit,
  close,
}: {
  graph: Project
  commit: (graph: Project) => void
  close: () => void
}) {
  const [editing, setEditing] = useState<string | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const vars = graph.variables ?? []
  const [query, setQuery] = useState('')
  const filtered = vars.filter((v) =>
    [v.name, v.description ?? ''].some((s) => s.toLowerCase().includes(query.trim().toLowerCase())),
  )
  return (
    <div className="variable-manager">
      <p className="note">{t('变量保存流程中的信息。节点可以写入结果，后续步骤可以读取或判断这些值。')}</p>
      {graph.nodes.some((n) => n.data.kind === 'agent') && (
        <p className="note">{t('各 Agent 独立读写变量，跨区传值请配置 Agent 连线。')}</p>
      )}
      <div className="var-tools">
        {vars.length > 5 ? (
          <input
            className="var-search"
            type="search"
            placeholder={t('搜索变量')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        ) : (
          <strong>
            State <span>{vars.length}</span>
          </strong>
        )}
        <button
          className="btn primary"
          disabled={editing !== null}
          onClick={() => {
            setEditing('')
            setRemoving(null)
          }}
        >
          <Plus />
          {t('新建变量')}
        </button>
      </div>
      {editing !== null && (
        <VariableForm
          key={editing}
          graph={graph}
          previous={vars.find((v) => v.name === editing)}
          save={(v) => {
            commit(saveVariable(graph, v, editing))
            setEditing(null)
            setQuery('')
          }}
          cancel={() => setEditing(null)}
        />
      )}
      {!vars.length && editing === null && (
        <div className="var-empty">
          <VariableIcon size={29} />
          <strong>{t('还没有流程变量')}</strong>
          <p>{t('可以从这里新建，也可以在节点的「输入与输出」中直接添加。')}</p>
        </div>
      )}
      {!!vars.length && (
        <div className="var-list">
          <div className="var-row var-head">
            <span>{t('变量名称')}</span>
            <span>{t('类型')}</span>
            <span>{t('写入节点')}</span>
            <span>{t('读取节点')}</span>
            <span />
          </div>
          {filtered.map((v) => {
            const { writers, readers } = usage(graph, v.name)
            const refs = usage(graph, v.name, true)
            const used = !!(refs.writers.length || refs.readers.length)
            return (
              <div key={v.name}>
                <div className="var-row">
                  <div>
                    <strong>{v.name}</strong>
                    {v.description && <small>{v.description}</small>}
                  </div>
                  <span className={'value-type ' + v.type}>{typeName(v.type)}</span>
                  <span className="usage" data-label={t('写入节点')}>
                    {writers.map((n) => title(n.data)).join(' · ') || '—'}
                  </span>
                  <span className="usage" data-label={t('读取节点')}>
                    {readers.map((n) => title(n.data)).join(' · ') || '—'}
                  </span>
                  <div className="var-controls">
                    <button
                      className="icon-btn"
                      disabled={editing !== null}
                      aria-label={t('编辑变量') + ' ' + v.name}
                      title={t('编辑变量')}
                      onClick={() => {
                        setRemoving(null)
                        setEditing(v.name)
                      }}
                    >
                      <Pencil />
                    </button>
                    <button
                      className="icon-btn"
                      disabled={editing !== null}
                      aria-label={t('删除变量') + ' ' + v.name}
                      title={t('删除变量')}
                      onClick={() => setRemoving(removing === v.name ? null : v.name)}
                    >
                      <Trash2 />
                    </button>
                  </div>
                </div>
                {removing === v.name && (
                  <div className="remove-var">
                    {used
                      ? writers.length || readers.length
                        ? t('变量仍被引用。请先移除节点或分支中的绑定，再删除变量。')
                        : t('重命名会更新引用。切换模式前的绑定也会保留，请切回原模式解除绑定。')
                      : t('确定删除「{name}」？', { name: v.name })}
                    <button className="mini-action" onClick={() => setRemoving(null)}>
                      {t('取消')}
                    </button>
                    {!used && (
                      <button
                        className="mini-action danger"
                        onClick={() => {
                          commit({ ...graph, variables: vars.filter((item) => item.name !== v.name) })
                          setRemoving(null)
                          setQuery('')
                        }}
                      >
                        {t('确认删除')}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          })}
          {!filtered.length && <p className="note">{t('没有匹配的变量')}</p>}
        </div>
      )}
      <div className="modal-footer">
        <button className="btn" onClick={close}>
          {t('完成')}
        </button>
      </div>
    </div>
  )
}

export function Prompt({ graph, data, edit, create }: Shared) {
  const field = useRef<HTMLTextAreaElement>(null)
  const [show, setShow] = useState(false)
  const [tooLong, setTooLong] = useState(false)
  const [adding, setAdding] = useState(false)
  const [filter, setFilter] = useState('')
  const [focus, setFocus] = useState(0)
  const cursor = useRef([0, 0])
  const caret = useRef<number | null>(null)
  useLayoutEffect(() => {
    const at = caret.current
    if (at === null) return
    caret.current = null
    field.current?.focus()
    field.current?.setSelectionRange(at, at)
  })
  const vars = (graph.variables ?? []).filter((v) => v.name.toLowerCase().includes(filter.toLowerCase()))
  const close = () => {
    setTooLong(false)
    setShow(false)
    setAdding(false)
    setFilter('')
    setFocus(0)
  }
  function insert(v: Variable, newVar = false) {
    const [a, b] = cursor.current
    const text = '{{' + v.name + '}}'
    const tail = data.note.slice(a, b).startsWith('{{')
      ? data.note.slice(b).replace(/^}}/, '')
      : data.note.slice(b)
    const note = data.note.slice(0, a) + text + tail
    if (note.length > 5000) {
      setTooLong(true)
      return
    }
    caret.current = a + text.length
    if (newVar) create(v, { note })
    else edit({ note })
    close()
  }
  const suggest = (el: HTMLTextAreaElement) => {
    const at = el.selectionStart
    const match = el.value.slice(0, at).match(/\{\{([^{}\n]{0,40})$/)
    if (!match) {
      close()
      return
    }
    cursor.current = [at - match[0].length, at]
    setFilter(match[1])
    setShow(true)
    setFocus(0)
  }
  return (
    <div
      className="field prompt-wrap"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close()
      }}
    >
      <div className="io-head">
        <label htmlFor="node-prompt">{t('提示词')}</label>
        <button
          className="mini-action"
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            if (show) return close()
            const el = field.current!
            cursor.current = [el.selectionStart, el.selectionEnd]
            setShow(true)
          }}
        >
          <Braces size={14} />
          {t('插入变量')}
        </button>
      </div>
      <textarea
        id="node-prompt"
        ref={field}
        rows={4}
        maxLength={5000}
        value={data.note}
        placeholder={t('描述这个步骤的业务要求…')}
        onChange={(e) => {
          edit({ note: e.target.value })
          suggest(e.target)
        }}
        onClick={(e) => suggest(e.currentTarget)}
        onKeyDown={(e) => {
          if (!show || e.nativeEvent.isComposing) return
          if (e.key === 'Escape') {
            e.stopPropagation()
            close()
          }
          if (vars.length && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
            e.preventDefault()
            setFocus((focus + (e.key === 'ArrowDown' ? 1 : vars.length - 1)) % vars.length)
          }
          if (e.key === 'Enter' && vars[focus]) {
            e.preventDefault()
            insert(vars[focus])
          }
        }}
      />
      {show && (
        <div className="prompt-pick">
          {tooLong && (
            <p role="alert" className="var-error">
              {t('提示词过长，无法插入变量。')}
            </p>
          )}
          {adding ? (
            <VariableForm graph={graph} compact save={(v) => insert(v, true)} cancel={close} />
          ) : (
            <>
              <div className="suggestions">
                {vars.map((v, i) => (
                  <button
                    className={focus === i ? 'highlight' : ''}
                    key={v.name}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insert(v)}
                  >
                    <Braces size={14} />
                    {v.name}
                    <small>{typeName(v.type)}</small>
                  </button>
                ))}
              </div>
              <button className="mini-action" onClick={() => setAdding(true)}>
                <Plus size={14} />
                {t('新建变量')}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

function Bindings({
  graph,
  names,
  label,
  locked = [],
  single,
  textOnly,
  onUpdate,
}: {
  graph: Project
  names: string[]
  label: string
  locked?: string[]
  single?: boolean
  textOnly?: boolean
  onUpdate: (names: string[], created?: Variable) => void
}) {
  const [adding, setAdding] = useState(false)
  const available = (graph.variables ?? []).filter(
    (v) => !names.includes(v.name) && (!textOnly || v.type === 'text'),
  )
  const add = (v: Variable, create = false) => {
    onUpdate(single ? [v.name] : [...names, v.name], create ? v : undefined)
    setAdding(false)
  }
  return (
    <div className="bind-group">
      <div className="io-head">
        <strong>{label}</strong>
        <button type="button" className="mini-action" onClick={() => setAdding(!adding)}>
          <Plus size={14} />
          {t('新建变量')}
        </button>
      </div>
      {names.map((name) => {
        const v = graph.variables?.find((item) => item.name === name)
        return (
          <div key={name} className="binding">
            <span>{name}</span>
            {v && <small className={'value-type ' + v.type}>{typeName(v.type)}</small>}
            {locked.includes(name) ? (
              <small title={t('在提示词中删除引用即可移除')}>{t('提示词')}</small>
            ) : (
              <button
                title={t('解除绑定')}
                aria-label={t('解除绑定') + ' ' + name}
                onClick={() => onUpdate(names.filter((n) => n !== name))}
              >
                <X size={14} />
              </button>
            )}
          </div>
        )
      })}
      {adding ? (
        <VariableForm
          graph={graph}
          compact
          textOnly={textOnly}
          save={(v) => add(v, true)}
          cancel={() => setAdding(false)}
        />
      ) : (
        <select
          aria-label={label}
          value=""
          onChange={(e) => {
            if (e.target.value === '+') setAdding(true)
            else add(available.find((v) => v.name === e.target.value)!)
          }}
        >
          <option disabled value="">
            {single && names.length ? t('更换变量') : t('选择变量')}
          </option>
          {available.map((v) => (
            <option key={v.name} value={v.name}>
              {v.name} · {typeName(v.type)}
            </option>
          ))}
          <option value="+">＋ {t('新建变量')}</option>
        </select>
      )}
    </div>
  )
}

export function NodeIO({ graph, data, edit, create }: Shared) {
  const [open, setOpen] = useState(false)
  const inputs = reads(data),
    outputs = writes(data)
  const promptVars = inPrompt(data)
  const update = (patch: Partial<Step>, v?: Variable) => (v ? create(v, patch) : edit(patch))
  return (
    <div className="io-section">
      <button className="io-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <ChevronDown size={15} />
        {t('输入与输出')}
        <span>
          {inputs.length || outputs.length ? (
            <>
              <ArrowDownLeft />
              {inputs.length}
              <ArrowUpRight />
              {outputs.length}
            </>
          ) : data.structured ? (
            t('结构化输出')
          ) : (
            t('默认')
          )}
        </span>
      </button>
      {open && (
        <div className="io-body">
          {data.kind !== 'start' && (
            <Bindings
              graph={graph}
              names={inputs}
              locked={promptVars}
              label={t('输入变量')}
              onUpdate={(list, v) => update({ inputs: list.filter((n) => !promptVars.includes(n)) }, v)}
            />
          )}
          {data.kind === 'llm' && (
            <div>
              <strong>{t('输出格式')}</strong>
              <div className="dispatch" role="group" aria-label={t('输出格式')}>
                <button aria-pressed={!data.structured} onClick={() => edit({ structured: false })}>
                  {t('自由文本')}
                </button>
                <button aria-pressed={!!data.structured} onClick={() => edit({ structured: true })}>
                  {t('结构化输出')}
                </button>
              </div>
            </div>
          )}
          {data.kind !== 'end' &&
            (data.kind === 'start' || data.structured ? (
              <Bindings
                key="fields"
                graph={graph}
                names={outputs}
                label={data.kind === 'start' ? t('初始变量') : t('输出字段')}
                onUpdate={(outputs, v) => update({ outputs }, v)}
              />
            ) : (
              <Bindings
                key="single"
                graph={graph}
                names={outputs}
                single
                textOnly={data.kind === 'llm'}
                label={t('写入变量')}
                onUpdate={(list, v) => update({ output: list[0] }, v)}
              />
            ))}
          <p className="note">
            {data.kind === 'start'
              ? t('在流程开始时提供这些变量的值。')
              : data.kind === 'end'
                ? t('选择最终返回的变量，留空时保留完整结果。')
                : data.structured
                  ? t('每个输出字段写入同名变量，后续步骤可以直接引用。')
                  : t('留空时沿用默认输入与输出。')}
          </p>
        </div>
      )}
    </div>
  )
}

export function RuleEditor({
  graph,
  rule,
  update,
  create,
  hasDefault,
}: {
  hasDefault: boolean
  graph: Project
  rule?: Rule
  update: (rule: Rule) => void
  create: (variable: Variable, rule: Rule) => void
}) {
  const [adding, setAdding] = useState<number | null>(null)
  const vars = graph.variables ?? []
  const newTest = (v?: Variable): Test => ({ variable: v?.name ?? '', op: allowed(v?.type)[0], value: '' })
  const tests = rule?.tests.length ? rule.tests : [newTest(vars[0])]
  const mode = rule?.mode ?? 'text'
  const change = (i: number, test: Test, v?: Variable) => {
    const patch = { mode, tests: tests.map((other, j) => (j === i ? test : other)) }
    if (v) create(v, patch)
    else update(patch)
    setAdding(null)
  }
  return (
    <div className="rule-editor">
      <div role="group" aria-label={t('判断方式')} className="dispatch">
        {(['text', 'all', 'default'] as const).map((m) => (
          <button
            key={m}
            disabled={m === 'default' && hasDefault && mode !== 'default'}
            title={m === 'default' && hasDefault ? t('另一路径已设为默认，请先修改那条路径。') : undefined}
            aria-pressed={m === mode || (m === 'all' && mode === 'any')}
            onClick={() => {
              if (m === 'all' && mode === 'any') return
              setAdding(null)
              update({ mode: m, tests: m === 'all' ? tests : (rule?.tests ?? []) })
            }}
          >
            {m === 'text' ? t('文字描述') : m === 'all' ? t('变量判断') : t('默认路径')}
          </button>
        ))}
      </div>
      {mode === 'default' && (
        <p className="note">{t('其他条件都不满足时走这条路径。每个分支只能有一条默认路径。')}</p>
      )}
      {isExpression(rule) && (
        <>
          {tests.length > 1 && (
            <div className="dispatch">
              <button aria-pressed={mode === 'all'} onClick={() => update({ mode: 'all', tests })}>
                {t('全部满足（且）')}
              </button>
              <button aria-pressed={mode === 'any'} onClick={() => update({ mode: 'any', tests })}>
                {t('任一满足（或）')}
              </button>
            </div>
          )}
          {tests.map((test, i) => {
            const v = vars.find((v) => v.name === test.variable)
            return (
              <div className="rule-test" key={i}>
                <div>
                  <select
                    value={test.variable}
                    aria-label={t('条件变量')}
                    onChange={(e) => {
                      if (e.target.value === '+') setAdding(i)
                      else change(i, newTest(vars.find((v) => v.name === e.target.value)))
                    }}
                  >
                    <option value="" disabled>
                      {t('选择变量')}
                    </option>
                    {vars.map((v) => (
                      <option key={v.name} value={v.name}>
                        {v.name} · {typeName(v.type)}
                      </option>
                    ))}
                    <option value="+">＋ {t('新建变量')}</option>
                  </select>
                  {tests.length > 1 && (
                    <button
                      aria-label={t('移除条件')}
                      onClick={() => {
                        setAdding(null)
                        update({ mode, tests: tests.filter((_, j) => j !== i) })
                      }}
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
                {adding === i ? (
                  <VariableForm
                    graph={graph}
                    compact
                    save={(item) => change(i, newTest(item), item)}
                    cancel={() => setAdding(null)}
                  />
                ) : (
                  v && (
                    <div>
                      <select
                        aria-label={t('比较方式')}
                        value={test.op}
                        onChange={(e) => change(i, { ...test, op: e.target.value as Test['op'] })}
                      >
                        {allowed(v.type).map((op) => (
                          <option value={op} key={op}>
                            {operators()[op]}
                          </option>
                        ))}
                      </select>
                      {needsValue(test.op) && (
                        <input
                          type={v.type === 'number' ? 'number' : 'text'}
                          maxLength={120}
                          placeholder={t('比较值')}
                          aria-label={t('比较值')}
                          value={test.value}
                          onChange={(e) => change(i, { ...test, value: e.target.value.slice(0, 120) })}
                        />
                      )}
                    </div>
                  )
                )}
              </div>
            )
          })}
          <button
            className="mini-action"
            onClick={() => update({ mode, tests: [...tests, newTest(vars[0])] })}
          >
            <Plus size={14} />
            {t('添加条件')}
          </button>
          <p className="note">{t('按连线创建顺序选择首个匹配的路径，默认路径始终最后判断。')}</p>
        </>
      )}
    </div>
  )
}
