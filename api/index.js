import 'reflect-metadata'
import { Ignitor } from '@adonisjs/core'

const APP_ROOT = new URL('../', import.meta.url)

const ignitor = new Ignitor(APP_ROOT, {
  importer: (filePath) => {
    if (filePath.startsWith('./') || filePath.startsWith('../')) {
      return import(new URL(filePath, APP_ROOT).href)
    }
    return import(filePath)
  },
})

let appHandlerPromise

async function createAppHandler() {
  const app = ignitor.createApp('web')
  await app.init()
  await app.boot()
  await app.start(() => {})
  const server = app.container.use('server')

  return server.handle.bind(server)
}

export default async function handler(req, res) {
  if (!appHandlerPromise) {
    appHandlerPromise = createAppHandler().catch((error) => {
      appHandlerPromise = undefined
      throw error
    })
  }

  const appHandler = await appHandlerPromise
  return appHandler(req, res)
}
