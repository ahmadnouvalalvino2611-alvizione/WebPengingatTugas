import { randomUUID } from 'node:crypto'
import { mkdir, rm } from 'node:fs/promises'
import type { MultipartFile } from '@adonisjs/bodyparser/types'
import Task, { type TaskSubtask } from '#models/task'
import { createTaskValidator, taskFiltersValidator } from '#validators/task'
import type { HttpContext } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'

const attachmentOptions = {
  size: '10mb',
  extnames: [
    'pdf',
    'doc',
    'docx',
    'xls',
    'xlsx',
    'ppt',
    'pptx',
    'txt',
    'md',
    'csv',
    'jpg',
    'jpeg',
    'png',
    'webp',
  ],
}

export default class TasksController {
  async index({ auth, request, view }: HttpContext) {
    const user = auth.user!
    const filters = await request.validateUsing(taskFiltersValidator)
    const statusFilter = filters.status ?? 'all'
    const userTasks = await Task.query().where('userId', user.id).orderBy('createdAt', 'desc')
    userTasks.forEach((task) => {
      task.subtasks = task.subtasks ?? []
    })
    const categories = [...new Set(userTasks.map((task) => task.category).filter(Boolean))].sort()
    const now = DateTime.utc()

    let tasksQuery = Task.query().where('userId', user.id)

    if (statusFilter !== 'all') {
      tasksQuery = tasksQuery.where('status', statusFilter)
    }

    if (filters.category) {
      tasksQuery = tasksQuery.where('category', filters.category)
    }

    if (filters.search) {
      const search = `%${filters.search.toLowerCase()}%`
      tasksQuery = tasksQuery.where((query) => {
        query
          .whereRaw('LOWER(title) LIKE ?', [search])
          .orWhereRaw('LOWER(description) LIKE ?', [search])
      })
    }

    const tasks = await tasksQuery.orderBy('createdAt', 'desc')
    tasks.forEach((task) => {
      task.subtasks = task.subtasks ?? []
    })
    const priorityRank = { high: 0, medium: 1, low: 2 }
    if (filters.sort === 'due_soon') {
      tasks.sort((first, second) => {
        if (!first.dueDate) return 1
        if (!second.dueDate) return -1
        return first.dueDate.toMillis() - second.dueDate.toMillis()
      })
    } else if (filters.sort === 'priority') {
      tasks.sort((first, second) => priorityRank[first.priority] - priorityRank[second.priority])
    }
    const deadlineReminderLimit = now.plus({ hours: 24 })
    const dueSoonTasks = userTasks.filter(
      (task) =>
        task.status !== 'done' &&
        task.dueDate !== null &&
        task.dueDate.toUTC().toMillis() >= now.toMillis() &&
        task.dueDate.toUTC().toMillis() <= deadlineReminderLimit.toMillis()
    )

    return view.render('pages/dashboard', {
      tasks,
      dueSoonTasks,
      calendarTasks: userTasks
        .filter((task) => task.dueDate)
        .sort((first, second) => {
          return first.dueDate!.toMillis() - second.dueDate!.toMillis()
        }),
      categories,
      filters: {
        search: filters.search ?? '',
        status: statusFilter,
        category: filters.category ?? '',
        sort: filters.sort ?? 'newest',
        view: filters.view ?? 'list',
      },
      stats: {
        total: userTasks.length,
        todo: userTasks.filter((task) => task.status === 'todo').length,
        inProgress: userTasks.filter((task) => task.status === 'in_progress').length,
        done: userTasks.filter((task) => task.status === 'done').length,
        overdue: userTasks.filter(
          (task) =>
            task.status !== 'done' &&
            task.dueDate !== null &&
            task.dueDate.toUTC().toMillis() < now.toMillis()
        ).length,
      },
      today: now,
      userName: user.fullName ?? user.email,
    })
  }

  async store({ auth, request, response, session }: HttpContext) {
    const data = await request.validateUsing(createTaskValidator)
    const upload = request.file('attachment', attachmentOptions)
    const uploadError = this.validateAttachment(upload)

    if (uploadError) {
      session.flash('error', uploadError)
      return response.redirect().back()
    }

    const storedAttachment = upload ? await this.storeAttachment(upload) : null

    try {
      const taskPayload = {
        userId: auth.user!.id,
        title: data.title,
        description: data.description || null,
        category: data.category || null,
        status: data.status ?? 'todo',
        priority: data.priority ?? 'medium',
        dueDate: this.toDateTime(data.dueDate, data.dueDateTimezoneOffset),
        attachmentPath: storedAttachment?.path ?? null,
        attachmentName: storedAttachment?.name ?? null,
      }
      await Task.create(
        (await this.hasSubtasksColumn())
          ? { ...taskPayload, subtasks: this.parseSubtasks(data.subtasks) }
          : taskPayload
      )
    } catch (error) {
      if (storedAttachment) {
        await rm(this.attachmentFilePath(storedAttachment.path), { force: true })
      }
      throw error
    }

    session.flash('success', 'Tugas berhasil ditambahkan.')
    return response.redirect().toRoute('dashboard')
  }

  async edit({ auth, params, view }: HttpContext) {
    const user = auth.user!
    const task = await this.findUserTask(params.id, user.id)

    return view.render('pages/tasks/edit', {
      task,
      userName: user.fullName ?? user.email,
    })
  }

  async update({ auth, params, request, response, session }: HttpContext) {
    const data = await request.validateUsing(createTaskValidator)
    const upload = request.file('attachment', attachmentOptions)
    const uploadError = this.validateAttachment(upload)

    if (uploadError) {
      session.flash('error', uploadError)
      return response.redirect().back()
    }

    const task = await this.findUserTask(params.id, auth.user!.id)
    const previousAttachmentPath = task.attachmentPath
    const storedAttachment = upload ? await this.storeAttachment(upload) : null

    try {
      const taskPayload = {
        title: data.title,
        description: data.description || null,
        category: data.category || null,
        status: data.status ?? task.status,
        priority: data.priority ?? task.priority,
        dueDate: this.toDateTime(data.dueDate, data.dueDateTimezoneOffset),
        attachmentPath: storedAttachment?.path ?? task.attachmentPath,
        attachmentName: storedAttachment?.name ?? task.attachmentName,
      }
      task.merge(
        (await this.hasSubtasksColumn())
          ? { ...taskPayload, subtasks: this.parseSubtasks(data.subtasks) }
          : taskPayload
      )
      await task.save()
    } catch (error) {
      if (storedAttachment) {
        await rm(this.attachmentFilePath(storedAttachment.path), { force: true })
      }
      throw error
    }

    if (storedAttachment && previousAttachmentPath) {
      await rm(this.attachmentFilePath(previousAttachmentPath), { force: true })
    }

    session.flash('success', 'Tugas berhasil diperbarui.')
    return response.redirect().toRoute('dashboard')
  }

  async downloadAttachment({ auth, params, response }: HttpContext) {
    const task = await this.findUserTask(params.id, auth.user!.id)

    if (!task.attachmentPath || !task.attachmentName) {
      response.notFound('Lampiran tidak ditemukan.')
      return
    }

    response.attachment(
      this.attachmentFilePath(task.attachmentPath),
      task.attachmentName,
      'attachment',
      true,
      (error) =>
        error.code === 'ENOENT'
          ? ['Lampiran tidak ditemukan.', 404]
          : ['Tidak dapat mengunduh lampiran.', 500]
    )
  }

  async toggleSubtask({ auth, params, response, session }: HttpContext) {
    if (!(await this.hasSubtasksColumn())) {
      return response.redirect().back()
    }
    const task = await this.findUserTask(params.id, auth.user!.id)
    const index = Number(params.index)
    const subtask = task.subtasks[index]

    if (!subtask) {
      return response.notFound('Subtask tidak ditemukan.')
    }

    subtask.done = !subtask.done
    task.subtasks = [...task.subtasks]
    await task.save()
    session.flash('success', subtask.done ? 'Subtask selesai.' : 'Subtask dibuka kembali.')
    return response.redirect().back()
  }

  async destroy({ auth, params, response, session }: HttpContext) {
    const task = await this.findUserTask(params.id, auth.user!.id)
    const attachmentPath = task.attachmentPath
    await task.delete()

    if (attachmentPath) {
      await rm(this.attachmentFilePath(attachmentPath), { force: true })
    }

    session.flash('success', 'Tugas berhasil dihapus.')
    return response.redirect().toRoute('dashboard')
  }

  private validateAttachment(file: MultipartFile | null) {
    if (!file) return null

    file.validate()
    if (file.isValid) return null

    return file.errors.map((error) => error.message).join(' ')
  }

  private async storeAttachment(file: MultipartFile) {
    if (!file.extname) {
      throw new Error('Lampiran harus memiliki ekstensi file yang valid.')
    }

    const path = `${randomUUID()}.${file.extname.toLowerCase()}`
    const directory = app.makePath('storage', 'tasks')
    await mkdir(directory, { recursive: true })
    await file.move(directory, { name: path })

    const clientFileName = file.clientName.replace(/\\/g, '/').split('/').pop() ?? ''
    const name = [...clientFileName]
      .filter((character) => {
        const code = character.charCodeAt(0)
        return code >= 32 && code !== 127
      })
      .join('')
      .slice(0, 255)

    return { path, name: name || 'lampiran' }
  }

  private attachmentFilePath(path: string) {
    return app.makePath('storage', 'tasks', path)
  }

  private async findUserTask(id: string, userId: number) {
    return Task.query().where('id', id).where('userId', userId).firstOrFail()
  }

  private parseSubtasks(value: string | undefined): TaskSubtask[] {
    return (value ?? '')
      .split(/\r?\n/)
      .map((title) => title.trim())
      .filter(Boolean)
      .map((title) => ({ title, done: false }))
  }

  private async hasSubtasksColumn() {
    return db.connection().schema.hasColumn('tasks', 'subtasks')
  }

  private toDateTime(value: Date | DateTime | '' | undefined, timezoneOffset?: number) {
    if (value instanceof DateTime) {
      return value.setZone('utc', { keepLocalTime: true }).plus({ minutes: timezoneOffset ?? 0 })
    }

    return value instanceof Date
      ? DateTime.fromJSDate(value)
          .setZone('utc', { keepLocalTime: true })
          .plus({ minutes: timezoneOffset ?? 0 })
      : null
  }
}
