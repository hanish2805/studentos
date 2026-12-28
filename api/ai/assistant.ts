import {
  handleAIAssistantRequest,
  type MinimalRequest,
  type MinimalResponse,
} from '../_lib/aiBackend.js';

export default async function handler(req: MinimalRequest, res: MinimalResponse): Promise<void> {
  await handleAIAssistantRequest(req, res);
}
