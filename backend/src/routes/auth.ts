import { FastifyPluginAsync } from 'fastify';
import bcrypt from 'bcrypt';
import { User } from '../models/User';

const authRoutes: FastifyPluginAsync = async (fastify, opts) => {
  
  fastify.post('/register', async (request, reply) => {
    try {
      const { email, password, fullName } = request.body as any;

      if (!email || !password) {
        return reply.code(400).send({ error: 'Email and password are required' });
      }

      const existingUser = await User.findOne({ email });
      if (existingUser) {
        return reply.code(400).send({ error: 'Email already in use' });
      }

      const saltRounds = 10;
      const passwordHash = await bcrypt.hash(password, saltRounds);

      const newUser = new User({
        email,
        passwordHash,
        fullName
      });

      await newUser.save();

      const token = fastify.jwt.sign({ userId: newUser._id, email: newUser.email });

      return reply.code(201).send({
        message: 'User registered successfully',
        token,
        user: { id: newUser._id, email: newUser.email, fullName: newUser.fullName }
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.code(500).send({ error: 'Internal server error' });
    }
  });

  fastify.post('/login', async (request, reply) => {
    try {
      const { email, password } = request.body as any;

      if (!email || !password) {
        return reply.code(400).send({ error: 'Email and password are required' });
      }

      const user = await User.findOne({ email });
      if (!user) {
        return reply.code(401).send({ error: 'Invalid email or password' });
      }

      const isMatch = await bcrypt.compare(password, user.passwordHash);
      if (!isMatch) {
        return reply.code(401).send({ error: 'Invalid email or password' });
      }

      const token = fastify.jwt.sign({ userId: user._id, email: user.email });

      return reply.send({
        message: 'Login successful',
        token,
        user: { id: user._id, email: user.email, fullName: user.fullName }
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.code(500).send({ error: 'Internal server error' });
    }
  });
};

export default authRoutes;
