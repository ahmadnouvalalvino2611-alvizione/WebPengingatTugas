import { test } from '@japa/runner'
import { createTaskValidator } from '#validators/task'
import { DateTime } from 'luxon'

test('validates a datetime-local deadline', async ({ assert }) => {
  const task = await createTaskValidator.validate({
    title: 'Review report',
    dueDate: '2026-12-04T11:00',
    dueDateTimezoneOffset: -420,
  })

  assert.isTrue(task.dueDate instanceof Date || DateTime.isDateTime(task.dueDate))
  assert.equal(task.dueDateTimezoneOffset, -420)
})

test('rejects an invalid datetime-local deadline', async ({ assert }) => {
  await assert.rejects(() =>
    createTaskValidator.validate({
      title: 'Review report',
      dueDate: 'not-a-date',
      dueDateTimezoneOffset: 0,
    })
  )
})
