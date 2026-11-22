import type { JobStatus } from '../api/types.ts'

interface Props {
  names: string[]
  /** The step the job is on. 0 means not started. */
  step: number
  status: JobStatus
}

type StepState = 'done' | 'active' | 'failed' | 'waiting'

function stateOf(number: number, step: number, status: JobStatus): StepState {
  if (status === 'done' || number < step) return 'done'
  if (number === step) return status === 'failed' ? 'failed' : status === 'running' ? 'active' : 'waiting'
  return 'waiting'
}

/** The steps of a job, with the finished ones checked and the failed one marked. */
export default function StepList({ names, step, status }: Props) {
  return (
    <ol className="steps">
      {names.map((name, i) => {
        const number = i + 1
        const state = stateOf(number, step, status)
        return (
          <li key={name} className={state} aria-current={state === 'active' ? 'step' : undefined}>
            <span className="dot" aria-hidden="true">{state === 'done' ? '✓' : state === 'failed' ? '!' : number}</span>
            <span>
              {name}
              <span className="visually-hidden">{state === 'done' ? ' (done)' : state === 'failed' ? ' (failed)' : state === 'active' ? ' (in progress)' : ''}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
