import {
  handleAIStatusRequest,
  type MinimalRequest,
  type MinimalResponse,
} from '../_lib/aiBackend.js';

export default function handler(req: MinimalRequest, res: MinimalResponse): void {
  handleAIStatusRequest(req, res);
}
