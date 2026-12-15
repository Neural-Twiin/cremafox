import { expect, test } from 'vitest'
import { docker, setup, startServer, success, volume, waitForHealth } from './helpers/docker'

const image = process.env.CREMA_IMAGE
if (!image) throw new Error('Set CREMA_IMAGE to the built image tag')

test('image has no declared volume or development storage bypass', () => {
  const config = JSON.parse(docker('image', 'inspect', '--format', '{{json .Config}}', image))
  expect(config.Volumes ?? {}).toEqual({})
  expect(config.Env).toContain("DATA_DIR=/data")
  expect(config.Env).not.toContainEqual(expect.stringMatching(/^CREMA_DEV_ALLOW_UNMOUNTED_DATA=/))
})

test.each([3000, 4312])('non-root server on port %i serves the shell and stops cleanly', async port => {
  const name = volume()
  success(setup(name))
  const id = startServer(name, port)
  try {
    const url = 'http://' + docker('port', id, `${port}/tcp`)
    const health = await waitForHealth(url)
    expect(docker('exec', id, 'id', '-u')).toMatch(/^[1-9]\d*$/)
    expect(health.status).toBe(200)
    expect(health.headers.get('content-type')).toMatch(/^application\/json/)
    expect(await health.json()).toEqual({ status: 'ok' })

    const shell = await fetch(url)
    expect(shell.status).toBe(200)
    expect(shell.headers.get('content-type')).toMatch(/^text\/html/)
    const html = await shell.text()
    const asset = html.match(/<script[^>]+src="(\/assets\/[^"]+\.js)"/)?.[1]
    expect(asset, html).toBeDefined()
    const script = await fetch(url + asset)
    expect(script.status).toBe(200)
    expect(script.headers.get('content-type')).toContain('javascript')
    expect((await script.text()).length).toBeGreaterThan(0)
    expect(await (await fetch(url + '/profiles')).text()).toBe(html)

    const start = performance.now()
    docker('stop', '--time', '5', id)
    expect(performance.now() - start).toBeLessThan(5000)
    expect(docker('inspect', '--format', '{{.State.ExitCode}}', id)).toBe('0')
  } catch (error) {
    console.error(docker('logs', id))
    throw error
  } finally {
    docker('rm', '-f', id)
  }
})
