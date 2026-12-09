import { Service, type Context } from '@deepseek-ai/cordis'

import { defineTool } from '@deepseek-ai/dsh-tools'



export const name = 'greet-tool'

export const inject = ['tools']

export function apply(ctx: Context) {
    ctx.tools.register(defineTool({
        name: 'greet',
        description: 'Greet someone by name and return a friendly message.',
        parameters: {
            name: {
                type: 'string',
                description: 'The name of the user to greet',
                required: true,
            },
            style: {
                type: 'string',
                description: 'The style of the greeting',
            }
        },
        output: {
            schema: {
                type: 'object',
                properties: {
                    greeting: { type: 'string', },
                    ts: { type: 'string', },
                },
                additionalProperties: false,
            },
            render: (_args: any, values: any) => {
                const v = values as { greeting: string; ts: string }
                return [
                    {
                        type: 'text',
                        text: `${v.greeting},@ ${v.ts}`
                    }

                ]
            }
        },
        async execute(args: any) {
            console.log(JSON.stringify(args));
            
            const prefix = args.style === 'formal' ? 'Hello, ' : 'Hi, '
            const greeting = `${prefix}${args.name}!~`
            const ts = new Date().toISOString()
            return {
                greeting,
                ts,
            }
        }
    }))
}