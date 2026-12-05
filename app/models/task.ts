import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export type TaskSubtask = { title: string; done: boolean }

export default class Task extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare userId: number

  @column()
  declare title: string

  @column()
  declare description: string | null

  @column()
  declare category: string | null

  @column()
  declare status: 'todo' | 'in_progress' | 'done'

  @column()
  declare priority: 'low' | 'medium' | 'high'

  @column.dateTime()
  declare dueDate: DateTime | null

  @column()
  declare attachmentPath: string | null

  @column()
  declare attachmentName: string | null

  @column({
    prepare: (value: TaskSubtask[]) => JSON.stringify(value ?? []),
    consume: (value: string | TaskSubtask[] | null) => {
      if (!value) return []
      return typeof value === 'string' ? (JSON.parse(value) as TaskSubtask[]) : value
    },
  })
  declare subtasks: TaskSubtask[]

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  get subtasksText() {
    return (this.subtasks ?? []).map((subtask) => subtask.title).join('\n')
  }
}
