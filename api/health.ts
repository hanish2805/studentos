import {
  handleHealthRequest,
  type MinimalRequest,
  type MinimalResponse,
} from './_lib/aiBackend.js';

export default function handler(req: MinimalRequest, res: MinimalResponse): void {
  handleHealthRequest(req, res);
}
