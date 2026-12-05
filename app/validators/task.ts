import vine from '@vinejs/vine'

const statuses = ['todo', 'in_progress', 'done'] as const
const priorities = ['low', 'medium', 'high'] as const

const dueDate = () =>
  vine.unionOfTypes([vine.literal(''), vine.date({ formats: ['YYYY-MM-DDTHH:mm'] })]).optional()

export const taskFiltersValidator = vine.create({
  search: vine.string().trim().maxLength(100).optional(),
  status: vine.enum(['all', ...statuses] as const).optional(),
  category: vine.string().trim().maxLength(60).optional(),
  sort: vine.enum(['newest', 'due_soon', 'priority'] as const).optional(),
  view: vine.enum(['list', 'calendar'] as const).optional(),
})

export const createTaskValidator = vine.create({
  title: vine.string().trim().minLength(1).maxLength(160),
  description: vine.string().trim().maxLength(2000).optional(),
  category: vine.string().trim().maxLength(60).optional(),
  status: vine.enum(statuses).optional(),
  priority: vine.enum(priorities).optional(),
  dueDate: dueDate(),
  dueDateTimezoneOffset: vine.number().min(-840).max(840).optional(),
  subtasks: vine.string().trim().maxLength(5000).optional(),
})
