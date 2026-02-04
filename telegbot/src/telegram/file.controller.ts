import { Controller, Get, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { TelegramService } from './telegram.service';

@Controller('file')
export class FileController {
  constructor(private readonly telegram: TelegramService) {}

  @Get(':fileId')
  async getFile(@Param('fileId') fileId: string, @Res({ passthrough: false }) res: Response): Promise<void> {
    const url = await this.telegram.getFileLink(fileId);
    if (!url) {
      res.status(404).json({ ok: false, error: 'File not found' });
      return;
    }
    const fetchRes = await fetch(url.toString());
    if (!fetchRes.ok) {
      res.status(502).json({ ok: false, error: 'Failed to fetch file from Telegram' });
      return;
    }
    const buffer = Buffer.from(await fetchRes.arrayBuffer());
    const contentType = fetchRes.headers.get('content-type') || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.send(buffer);
  }
}
