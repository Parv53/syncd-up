import * as authService from '../services/auth.service.js'

export async function checkAvailability(req, res, next) {
  try {
    const result = await authService.checkAvailability(req.body)
    res.json(result)
  } catch (err) {
    next(err)
  }
}

export async function login(req, res, next) {
  try {
    const result = await authService.login(req.body)
    res.json(result)
  } catch (err) {
    next(err)
  }
}

export async function register(req, res, next) {
  try {
    const result = await authService.register(req.body)
    res.status(201).json(result)
  } catch (err) {
    next(err)
  }
}

export async function me(req, res, next) {
  try {
    const profile = await authService.getProfile(req.user)
    res.json({ profile })
  } catch (err) {
    next(err)
  }
}

export async function updateMe(req, res, next) {
  try {
    const profile = await authService.updateProfile(req.user, req.body)
    res.json({ profile })
  } catch (err) {
    next(err)
  }
}
