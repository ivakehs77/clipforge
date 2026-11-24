// Types for the backend API. They match docs/api.md, so check that file first
// if you change anything here.

export type Mode = 'ai' | 'manual'

export type JobStatus = 'queued' | 'running' | 'done' | 'failed'

export interface Clip {
  /** Starts at 1. */
  number: number
  /** Where the clip starts in the original video, in seconds. */
  start: number
  /** Where the clip ends in the original video, in seconds. */
  end: number
  /** How the model rates this moment (AI mode). `null` in manual mode. */
  score: number | null
  /** Relative URL of the MP4. Works in <video src> and <a download>. */
  url: string
  /** What is said in the clip (from its captions), cut at about 220 characters. Empty if nobody speaks. */
  text?: string
}

export interface Job {
  /** 32 hex characters. */
  id: string
  mode: Mode
  /** "upload" for a file, "link" for a video link (one extra "Downloading video" step first). Missing on old jobs means "upload". */
  source?: 'upload' | 'link'
  status: JobStatus
  /** The file name, or for a link the video's title plus ".mp4". */
  filename: string
  num_clips: number
  /** 0 means not started. AI mode has 6 steps, manual mode has 3. */
  step: number
  total_steps: number
  /** What is happening now, ready to show the user. */
  message: string
  /** UTC time in ISO format. */
  created_at: string
  /** `null` until the job is done or failed. */
  finished_at: string | null
  /** `null`, or a message for the user when `status` is "failed". */
  error: string | null
  /** Empty until `status` is "done". */
  clips: Clip[]
}
