// server/routes/completions.js
const express = require('express')
const pool = require('../util/database')
const { getCoursesWithPrereqs, replaceCompletions } = require('../util/courseData')
const authenticateToken = require('../util/authenticateToken')

const router = express.Router()

// courses: array in the Section 5 shape, completed: array of ids
const isValidCompletionSet = (courses, completed) => {
    return completed.every(id => {
        const course = courses.find(c => c.id === id)
        return course && course.prerequisites.every(p => completed.includes(p))
    })
}

// Builds a readable message for the first course that breaks the rule
const describeProblem = (courses, completed) => {
    for (const id of completed) {
        const course = courses.find(c => c.id === id)
        if (!course) return `Course ${id} does not exist`
        const missing = course.prerequisites.filter(p => !completed.includes(p))
        if (missing.length > 0) {
            const names = missing.map(p => courses.find(c => c.id === p)?.number ?? p)
            return `${course.number} requires ${names.join(', ')}`
        }
    }
    return 'Invalid completion list'
}

router.get('/completions', authenticateToken, async (req, res) => {
    const userId = req.user.id
    try {
        const [rows] = await pool.query(
            'SELECT course_id FROM completions WHERE user_id = ? ORDER BY course_id',
            [userId]
        )
        res.json(rows.map(r => r.course_id))
    } catch (err) {
        res.status(500).json({ error: err.message })
    }
})

router.put('/completions', authenticateToken, async (req, res) => {
    const userId = req.user.id
    const body = req.body
    if (!Array.isArray(body) || !body.every(Number.isInteger)) {
        return res.status(400).json({ error: 'Body must be an array of course ids' })
    }
    const ids = [...new Set(body)].sort((a, b) => a - b)

    try {
        const courses = await getCoursesWithPrereqs(pool)
        if (!isValidCompletionSet(courses, ids)) {
            return res.status(400).json({ error: describeProblem(courses, ids) })
        }

        await replaceCompletions(pool, userId, ids)
        res.json(ids)
    } catch (err) {
        res.status(500).json({ error: err.message })
    }
})

module.exports = router