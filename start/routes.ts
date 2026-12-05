/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/

import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'
import router from '@adonisjs/core/services/router'

router.on('/').render('pages/home').as('home')

router
  .group(() => {
    router.get('signup', [controllers.NewAccount, 'create'])
    router.post('signup', [controllers.NewAccount, 'store'])

    router.get('login', [controllers.Session, 'create'])
    router.post('login', [controllers.Session, 'store'])
  })
  .use(middleware.guest())

router
  .group(() => {
    router.get('/dashboard', [controllers.Tasks, 'index']).as('dashboard')
    router.post('/tasks', [controllers.Tasks, 'store']).as('tasks.store')
    router.get('/tasks/:id/edit', [controllers.Tasks, 'edit']).as('tasks.edit')
    router.post('/tasks/:id', [controllers.Tasks, 'update']).as('tasks.update')
    router
      .post('/tasks/:id/subtasks/:index/toggle', [controllers.Tasks, 'toggleSubtask'])
      .as('tasks.subtasks.toggle')
    router.post('/tasks/:id/delete', [controllers.Tasks, 'destroy']).as('tasks.destroy')
    router
      .get('/tasks/:id/attachment', [controllers.Tasks, 'downloadAttachment'])
      .as('tasks.attachment')
    router.post('logout', [controllers.Session, 'destroy'])
  })
  .use(middleware.auth())
