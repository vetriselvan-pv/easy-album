import { FastifyPluginAsync } from 'fastify';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { r2Client } from '../config/r2';
import { Photo } from '../models/Photo';
import { Gallery } from '../models/Gallery';
import sharp from 'sharp';
import { v4 as uuidv4 } from 'uuid';

const photoRoutes: FastifyPluginAsync = async (fastify, opts) => {
  
  fastify.post('/upload', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    try {
      const data = await request.file();
      if (!data) {
        return reply.code(400).send({ error: 'No file uploaded' });
      }

      // We expect galleryId in the multipart fields
      const galleryIdField = data.fields.galleryId;
      if (!galleryIdField) {
        return reply.code(400).send({ error: 'galleryId is required' });
      }

      const galleryId = (galleryIdField as any).value;
      const gallery = await Gallery.findById(galleryId);
      if (!gallery) {
        return reply.code(404).send({ error: 'Gallery not found' });
      }

      // Check if photographer owns the gallery
      const user = request.user as any;
      if (gallery.photographerId.toString() !== user.userId) {
        return reply.code(403).send({ error: 'Unauthorized to upload to this gallery' });
      }

      const fileBuffer = await data.toBuffer();
      const baseFilename = `${uuidv4()}-${data.filename.replace(/[^a-zA-Z0-9.-]/g, '_')}`;

      const bucketName = process.env.R2_BUCKET_NAME || 'photo-curation-bucket';

      // 1. Original Image
      const originalKey = `galleries/${galleryId}/original/${baseFilename}`;
      await r2Client?.send(new PutObjectCommand({
        Bucket: bucketName,
        Key: originalKey,
        Body: fileBuffer,
        ContentType: data.mimetype
      }));

      // 2. Preview Image (e.g. 1920x1080 max for lightbox)
      const previewBuffer = await sharp(fileBuffer)
        .resize({ width: 1920, height: 1080, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer();
      
      const previewKey = `galleries/${galleryId}/preview/${baseFilename}.webp`;
      await r2Client?.send(new PutObjectCommand({
        Bucket: bucketName,
        Key: previewKey,
        Body: previewBuffer,
        ContentType: 'image/webp'
      }));

      // 3. Thumbnail Image (e.g. 400px wide for grid)
      const thumbnailBuffer = await sharp(fileBuffer)
        .resize({ width: 400, withoutEnlargement: true })
        .webp({ quality: 70 })
        .toBuffer();
      
      const thumbnailKey = `galleries/${galleryId}/thumb/${baseFilename}.webp`;
      await r2Client?.send(new PutObjectCommand({
        Bucket: bucketName,
        Key: thumbnailKey,
        Body: thumbnailBuffer,
        ContentType: 'image/webp'
      }));

      // Save to database
      const newPhoto = new Photo({
        galleryId,
        fileName: data.filename,
        originalKey,
        previewKey,
        thumbnailKey,
        sortOrder: 0 // You can implement a sorting mechanism later
      });

      await newPhoto.save();

      return reply.code(201).send(newPhoto);
    } catch (error) {
      fastify.log.error(error);
      return reply.code(500).send({ error: 'Failed to upload photo' });
    }
  });

};

export default photoRoutes;
