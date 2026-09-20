import { FastifyPluginAsync } from 'fastify';
import { Wishlist } from '../models/Wishlist';
import { Gallery } from '../models/Gallery';
import { Photo } from '../models/Photo';

const wishlistRoutes: FastifyPluginAsync = async (fastify, opts) => {
  
  // Get wishlist for a gallery
  fastify.get('/:galleryId', async (request, reply) => {
    try {
      const { galleryId } = request.params as { galleryId: string };
      
      let wishlist = await Wishlist.findOne({ galleryId });
      
      if (!wishlist) {
        // Return empty wishlist instead of 404
        return reply.send({ galleryId, photoIds: [] });
      }

      return reply.send(wishlist);
    } catch (error) {
      fastify.log.error(error);
      return reply.code(500).send({ error: 'Failed to fetch wishlist' });
    }
  });

  // Update wishlist (Add/Remove items)
  fastify.put('/:galleryId', async (request, reply) => {
    try {
      const { galleryId } = request.params as { galleryId: string };
      const { photoIds } = request.body as { photoIds: string[] };

      const gallery = await Gallery.findById(galleryId);
      if (!gallery) {
        return reply.code(404).send({ error: 'Gallery not found' });
      }

      if (gallery.isSubmitted) {
        return reply.code(400).send({ error: 'Gallery is already submitted and cannot be modified' });
      }

      if (photoIds.length > gallery.albumLimit) {
        return reply.code(400).send({ error: `Cannot select more than the album limit of ${gallery.albumLimit} photos` });
      }

      // Verify all photoIds actually exist and belong to the gallery
      const validPhotosCount = await Photo.countDocuments({ _id: { $in: photoIds }, galleryId });
      if (validPhotosCount !== photoIds.length) {
         return reply.code(400).send({ error: 'Some photos do not exist or belong to another gallery' });
      }

      let wishlist = await Wishlist.findOne({ galleryId });
      if (wishlist) {
        wishlist.photoIds = photoIds as any;
        wishlist.updatedAt = new Date();
        await wishlist.save();
      } else {
        wishlist = new Wishlist({
          galleryId,
          photoIds
        });
        await wishlist.save();
      }

      return reply.send(wishlist);
    } catch (error) {
      fastify.log.error(error);
      return reply.code(500).send({ error: 'Failed to update wishlist' });
    }
  });

  // Submit wishlist and lock gallery
  fastify.post('/:galleryId/submit', async (request, reply) => {
    try {
      const { galleryId } = request.params as { galleryId: string };

      const gallery = await Gallery.findById(galleryId);
      if (!gallery) {
        return reply.code(404).send({ error: 'Gallery not found' });
      }

      if (gallery.isSubmitted) {
        return reply.code(400).send({ error: 'Gallery is already submitted' });
      }

      gallery.isSubmitted = true;
      await gallery.save();

      return reply.send({ message: 'Gallery submitted successfully', gallery });
    } catch (error) {
      fastify.log.error(error);
      return reply.code(500).send({ error: 'Failed to submit gallery' });
    }
  });

};

export default wishlistRoutes;
