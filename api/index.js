import 'reflect-metadata'
import { Ignitor } from '@adonisjs/core/ignitor'
import { fileURLToPath } from 'node:url'

const APP_ROOT = new URL('../build/', import.meta.url)

process.chdir(fileURLToPath(APP_ROOT))

const ignitor = new Ignitor(APP_ROOT, {
  importer: (filePath) => {
    if (filePath.startsWith('./') || filePath.startsWith('../')) {
      return import(new URL(filePath, APP_ROOT).href)
    }
    return import(filePath)
  },
}).tap((app) => {
  app.booting(async () => {
    await import(new URL('./start/env.js', APP_ROOT).href)
  })
})

let appHandlerPromise

async function createAppHandler() {
  const app = ignitor.createApp('web')
  await app.init()
  await app.boot()
  let appHandler
  await app.start(async () => {
    const server = await app.container.make('server')
    await server.boot()
    appHandler = server.handle.bind(server)
  })

  return appHandler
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
