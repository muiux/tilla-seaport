import 'dotenv/config';
import { Injectable, Logger } from '@nestjs/common';
import * as XLSX from 'xlsx';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { ContainerClient } from '@azure/storage-blob';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const prisma = new PrismaClient({ adapter });

@Injectable()
export class EtlService {
  private logger = new Logger(EtlService.name);

  async run() {
    this.logger.log('Starting ETL...');

    const containerUrl = process.env.AZURE_URL!;

    const containerClient = new ContainerClient(containerUrl);

    // list all blobs (files)
    for await (const blob of containerClient.listBlobsFlat()) {
      this.logger.log(`Processing blob: ${blob.name}`);

      const blockBlobClient = containerClient.getBlockBlobClient(blob.name);

      const downloadResponse = await blockBlobClient.download();

      const chunks: Buffer[] = [];

      for await (const chunk of downloadResponse.readableStreamBody as any) {
        chunks.push(chunk);
      }

      const buffer = Buffer.concat(chunks);

      if (blob.name.endsWith('.xlsx') || blob.name.endsWith('.xls')) {
        await this.processExcel(buffer);
      } else if (blob.name.endsWith('.json')) {
        await this.processJson(buffer);
      }
    }

    this.logger.log('ETL finished');
  }

  async processExcel(buffer: Buffer) {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const data = XLSX.utils.sheet_to_json(sheet);

    for (const row of data) {
      const clean = this.transform(row);
      if (!clean) continue;

      await prisma.seaport.upsert({
        where: { locode: clean.locode },
        update: clean,
        create: clean,
      });
    }
  }

  async processJson(buffer: Buffer) {
    const raw = JSON.parse(buffer.toString('utf-8'));
    const data = Array.isArray(raw) ? raw : Object.values(raw);

    for (const row of data) {
      const clean = this.transform(row);
      if (!clean) continue;

      await prisma.seaport.upsert({
        where: { locode: clean.locode },
        update: clean,
        create: clean,
      });
    }
  }


  transform(row: any) {
    try {
      const portName = row.portName?.trim();
      // Handle both field name variants
      const locode = (row.locode || row.unLocCode || row.portCode)?.trim().toUpperCase();

      if (!portName || !locode) return null;

      const latitude = parseFloat(row.latitude);
      const longitude = parseFloat(row.longitude);

      // Reject rows where mandatory coords are missing or invalid
      if (isNaN(latitude) || isNaN(longitude)) return null;

      // Derive countryIso from locode (first 2 chars are always the country code)
      const countryIso = locode.slice(0, 2) || null;

      return {
        portName,
        locode,
        latitude,
        longitude,
        timezone: row.timezone || row.appTimeZone || null,
        countryIso,
      };
    } catch {
      return null;
    }
  }
}