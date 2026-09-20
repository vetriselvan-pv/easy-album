import { FastifyPluginAsync } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import { Gallery } from '../models/Gallery';
import { Photo } from '../models/Photo';

const galleryRoutes: FastifyPluginAsync = async (fastify, opts) => {
  
  // Create a new gallery (Requires photographer auth)
  fastify.post('/', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    try {
      const { clientName, clientEmail, eventDate, albumLimit } = request.body as any;
      const user = request.user as any; // From JWT

      const newGallery = new Gallery({
        photographerId: user.userId,
        clientName,
        clientEmail,
        eventDate,
        albumLimit: albumLimit || 50,
        accessToken: uuidv4() // Generate unique token for client access
      });

      await newGallery.save();
      return reply.code(201).send(newGallery);
    } catch (error) {
      fastify.log.error(error);
      return reply.code(500).send({ error: 'Failed to create gallery' });
    }
  });

  // List all galleries for logged-in photographer
  fastify.get('/', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    try {
      const user = request.user as any;
      const galleries = await Gallery.find({ photographerId: user.userId }).sort({ createdAt: -1 });
      return reply.send(galleries);
    } catch (error) {
      fastify.log.error(error);
      return reply.code(500).send({ error: 'Failed to fetch galleries' });
    }
  });

  // Client facing: Validate token and fetch gallery metadata + photos
  fastify.get('/token/:accessToken', async (request, reply) => {
    try {
      const { accessToken } = request.params as { accessToken: string };
      
      const gallery = await Gallery.findOne({ accessToken });
      if (!gallery) {
        return reply.code(404).send({ error: 'Gallery not found or invalid token' });
      }

      // Fetch all photos for this gallery
      const photos = await Photo.find({ galleryId: gallery._id }).sort({ sortOrder: 1, createdAt: 1 });

      return reply.send({
        gallery,
        photos
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.code(500).send({ error: 'Failed to fetch gallery details' });
    }
  });
};

export default galleryRoutes;
