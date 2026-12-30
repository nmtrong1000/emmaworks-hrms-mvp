import type { DocumentType } from '@api/generated/prisma/enums';
import { type Actor, type TestWorld, readData } from './world';

export interface ProofFile {
  readonly uploadKey: string;
  readonly type: DocumentType;
  readonly fileName: string;
}

async function uploadSide(world: TestWorld, actor: Actor, fileName: string): Promise<ProofFile> {
  const contentType = 'image/jpeg';
  const response = await world
    .http()
    .post('/me/document-uploads')
    .set('Authorization', actor.token)
    .send({ fileName, contentType })
    .expect(201);
  const { uploadKey } = readData<{ uploadKey: string }>(response);
  world.files.upload(uploadKey, { sizeBytes: 2000, contentType });
  return { uploadKey, type: 'ID_CARD_COPY', fileName };
}

export async function uploadIdCard(world: TestWorld, actor: Actor): Promise<ProofFile[]> {
  return [
    await uploadSide(world, actor, 'mat-truoc.jpg'),
    await uploadSide(world, actor, 'mat-sau.jpg'),
  ];
}
