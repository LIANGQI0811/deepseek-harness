import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'

export const name = 'file-stats-tool'
export const inject = ['tools']

export function apply(ctx: Context) {
    ctx.tools.register(defineTool({
        name: 'file-stats-tool',
        description: 'Get the statistics of a file.',
        parameters: {
            path: {
                type: 'string',
                description: 'Absolute path to the directory to analyze',
                required: true,
            },
            extensions: {
                type: 'array',
                description: 'File extensions to include, e.g. [".ts", ".js"]. Omit to count all files.',
                items: {
                    type: 'string',
                },
            },
            excludeDis: {
                    type: 'array',
                    description: 'Directory names to skip, e.g. ["node_modules", "dist"]. Defaults to common ignore dirs.',
                    items: {
                        type: 'string',
                    },
                }
        },
        output: {
            schema: {
                type: 'object',
                properties: {
                    totalFiles: { type: 'integer' },
                    totalLines: { type: 'integer' },
                    byExtension: {
                        type: 'object',
                        additionalProperties: true,
                        properties: {},
                    },
                    targetPath: { type: 'string' },
                    truncated: { type: 'boolean' },
                },
                additionalProperties: false,
            },
            render: (_args: any, values: any) => {
                const v = values as {
                    totalFiles: number
                    totalLines: number
                    byExtension: Record<string, { files: number; lines: number }>
                    targetPath: string
                }
                const lines = [`## File Stats for ${v.targetPath}`]
                lines.push(`**Total:** ${v.totalFiles} files, ${v.totalLines} lines`)
                lines.push('| Extension | Files | Lines |')
                lines.push('|-----------|-------|-------|')
                // 按行数降序排列，最多的排最前面
                const sorted = Object.entries(v.byExtension)
                    .sort(([, a], [, b]) => b.lines - a.lines)
                for (const [ext, stat] of sorted) {
                    const extLabel = ext || '(no extension)'
                    lines.push(`| ${extLabel} | ${stat.files} | ${stat.lines} |`)
                }
                console.log(lines.join('\n'));
                return [{ type: 'text', text: lines.join('\n') }]
            }
        },
        async execute(args: any) {
            const root = args.path
            const includeExts = args.extensions?.length
                ? new Set(args.extensions.map((e: string) => e.startsWith('.') ? e : `.${e}`))
                : null
            const skipDirs = new Set(
                args.excludeDirs?.length
                    ? args.excludeDirs
                    : ['node_modules', 'dist', '.git', '.next', 'build', 'coverage'],
            )

            const byExt: Record<string, { files: number; lines: number }> = {}
            let totalFiles = 0
            let totalLines = 0
            let truncated = false
            const MAX_FILES = 500

            // 递归遍历目录
            function walk(dir: string) {
                if (totalFiles >= MAX_FILES) {
                    truncated = true
                    return
                }

                let entries: string[]
                try { entries = readdirSync(dir) } catch {
                    return // 无权限的目录直接跳过
                }

                for (const entry of entries) {
                    if (totalFiles >= MAX_FILES) {
                        truncated = true
                        return
                    }

                    const fullPath = join(dir, entry)

                    let st
                    try { st = statSync(fullPath) } catch {
                        continue // 符号链接损坏等情况直接跳过
                    }

                    if (st.isDirectory()) {
                        if (!skipDirs.has(entry)) walk(fullPath)
                    } else if (st.isFile()) {
                        const ext = extname(fullPath)
                        if (includeExts && !includeExts.has(ext)) continue

                        totalFiles++
                        let lines = 0
                        try {
                            const text = readFileSync(fullPath, 'utf-8')
                            lines = text.split('\n').length
                        } catch {
                            // 二进制文件或编码问题，行数记为 0
                            lines = 0
                        }
                        totalLines += lines

                        if (!byExt[ext]) byExt[ext] = { files: 0, lines: 0 }
                        byExt[ext].files++
                        byExt[ext].lines += lines
                    }
                }
            }

            walk(root)

            return {
                totalFiles,
                totalLines,
                byExtension: byExt,
                targetPath: root,
                truncated,
            }

        }
    }))
}