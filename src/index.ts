#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { 
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { UnsplashClient } from './unsplash-client.js';
import { UnsplashPhoto } from './types.js';

class UnsplashMCPServer {
  private server: Server;
  private unsplashClient: UnsplashClient;

  constructor() {
    const accessKey = process.env.UNSPLASH_ACCESS_KEY;
    if (!accessKey) {
      throw new Error('UNSPLASH_ACCESS_KEY environment variable is required');
    }

    this.unsplashClient = new UnsplashClient(accessKey);
    this.server = new Server(
      {
        name: 'unsplash-mcp',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.setupToolHandlers();
  }

  private setupToolHandlers() {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: 'search_images',
            description: 'Search Unsplash for stock images using keywords with optional filters for orientation, color, and content safety',
            inputSchema: {
              type: 'object',
              properties: {
                query: {
                  type: 'string',
                  description: 'Search keywords (e.g., "mountain landscape", "business meeting")',
                },
                page: {
                  type: 'number',
                  description: 'Page number for pagination (default: 1)',
                  default: 1,
                },
                per_page: {
                  type: 'number',
                  description: 'Number of images per page (1-30, default: 10)',
                  minimum: 1,
                  maximum: 30,
                  default: 10,
                },
                orientation: {
                  type: 'string',
                  enum: ['landscape', 'portrait', 'squarish'],
                  description: 'Filter by image orientation',
                },
                color: {
                  type: 'string',
                  enum: ['black_and_white', 'black', 'white', 'yellow', 'orange', 'red', 'purple', 'magenta', 'green', 'teal', 'blue'],
                  description: 'Filter by dominant color',
                },
                content_filter: {
                  type: 'string',
                  enum: ['low', 'high'],
                  description: 'Content safety filter level (default: low)',
                  default: 'low',
                },
              },
              required: ['query'],
            },
          },
          {
            name: 'get_random_image',
            description: 'Get random stock images from Unsplash with optional filters',
            inputSchema: {
              type: 'object',
              properties: {
                count: {
                  type: 'number',
                  description: 'Number of images to return (1-30, default: 1)',
                  minimum: 1,
                  maximum: 30,
                  default: 1,
                },
                collections: {
                  type: 'string',
                  description: 'Comma-separated collection IDs to filter by',
                },
                topics: {
                  type: 'string',
                  description: 'Comma-separated topic IDs to filter by',
                },
                username: {
                  type: 'string',
                  description: 'Filter by photographer username',
                },
                query: {
                  type: 'string',
                  description: 'Search keywords to filter random images',
                },
                orientation: {
                  type: 'string',
                  enum: ['landscape', 'portrait', 'squarish'],
                  description: 'Filter by image orientation',
                },
                content_filter: {
                  type: 'string',
                  enum: ['low', 'high'],
                  description: 'Content safety filter level (default: low)',
                  default: 'low',
                },
              },
            },
          },
          {
            name: 'get_image_details',
            description: 'Get detailed information about a specific Unsplash image including metadata and attribution',
            inputSchema: {
              type: 'object',
              properties: {
                photo_id: {
                  type: 'string',
                  description: 'The Unsplash photo ID',
                },
              },
              required: ['photo_id'],
            },
          },
          {
            name: 'get_image_url',
            description: 'Generate a properly sized image URL from an Unsplash photo with custom dimensions',
            inputSchema: {
              type: 'object',
              properties: {
                photo_id: {
                  type: 'string',
                  description: 'The Unsplash photo ID',
                },
                width: {
                  type: 'number',
                  description: 'Desired width in pixels',
                },
                height: {
                  type: 'number',
                  description: 'Desired height in pixels',
                },
                quality: {
                  type: 'number',
                  description: 'Image quality (1-100, default: 80)',
                  minimum: 1,
                  maximum: 100,
                  default: 80,
                },
                fit: {
                  type: 'string',
                  enum: ['crop', 'clip', 'scale'],
                  description: 'How to fit the image to dimensions (default: crop)',
                  default: 'crop',
                },
              },
              required: ['photo_id'],
            },
          },
        ],
      };
    });

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      switch (request.params.name) {
        case 'search_images':
          return this.handleSearchImages(request.params.arguments);
        case 'get_random_image':
          return this.handleGetRandomImage(request.params.arguments);
        case 'get_image_details':
          return this.handleGetImageDetails(request.params.arguments);
        case 'get_image_url':
          return this.handleGetImageUrl(request.params.arguments);
        default:
          throw new Error(`Unknown tool: ${request.params.name}`);
      }
    });
  }

  private async handleSearchImages(args: any) {
    const { query, page = 1, per_page = 10, orientation, color, content_filter = 'low' } = args;

    try {
      const response = await this.unsplashClient.searchPhotos(
        query,
        page,
        per_page,
        orientation,
        color,
        content_filter
      );

      const results = response.results.map(photo => ({
        id: photo.id,
        description: photo.description || photo.alt_description || 'No description',
        photographer: photo.user.name,
        photographer_url: photo.user.links.html,
        image_url: photo.urls.regular,
        download_url: photo.links.download_location,
        width: photo.width,
        height: photo.height,
        color: photo.color,
        attribution: this.unsplashClient.generateAttribution(photo),
        unsplash_url: photo.links.html,
      }));

      return {
        content: [
          {
            type: 'text',
            text: `Found ${response.total} images for "${query}" (showing page ${page})\n\n${results.map((photo, i) => 
              `${i + 1}. **${photo.description}**\n` +
              `   📷 By ${photo.photographer}\n` +
              `   📐 ${photo.width}×${photo.height}px\n` +
              `   🎨 ${photo.color}\n` +
              `   🔗 Image URL: ${photo.image_url}\n` +
              `   🏷️  Photo ID: ${photo.id}\n` +
              `   ⚖️  Attribution: ${photo.attribution}\n`
            ).join('\n')}`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error searching images: ${error instanceof Error ? error.message : 'Unknown error'}`,
          },
        ],
        isError: true,
      };
    }
  }

  private async handleGetRandomImage(args: any) {
    const { count = 1, collections, topics, username, query, orientation, content_filter = 'low' } = args;

    try {
      const response = await this.unsplashClient.getRandomPhoto(
        collections,
        topics,
        username,
        query,
        orientation,
        content_filter,
        count
      );

      const photos = Array.isArray(response) ? response : [response];
      const results = photos.map(photo => ({
        id: photo.id,
        description: photo.description || photo.alt_description || 'No description',
        photographer: photo.user.name,
        photographer_url: photo.user.links.html,
        image_url: photo.urls.regular,
        download_url: photo.links.download_location,
        width: photo.width,
        height: photo.height,
        color: photo.color,
        attribution: this.unsplashClient.generateAttribution(photo),
        unsplash_url: photo.links.html,
      }));

      return {
        content: [
          {
            type: 'text',
            text: `Random image${count > 1 ? 's' : ''}:\n\n${results.map((photo, i) => 
              `${i + 1}. **${photo.description}**\n` +
              `   📷 By ${photo.photographer}\n` +
              `   📐 ${photo.width}×${photo.height}px\n` +
              `   🎨 ${photo.color}\n` +
              `   🔗 Image URL: ${photo.image_url}\n` +
              `   🏷️  Photo ID: ${photo.id}\n` +
              `   ⚖️  Attribution: ${photo.attribution}\n`
            ).join('\n')}`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error getting random image: ${error instanceof Error ? error.message : 'Unknown error'}`,
          },
        ],
        isError: true,
      };
    }
  }

  private async handleGetImageDetails(args: any) {
    const { photo_id } = args;

    try {
      const photo = await this.unsplashClient.getPhotoDetails(photo_id);

      return {
        content: [
          {
            type: 'text',
            text: `**Image Details for ${photo.id}**\n\n` +
                  `📝 **Description:** ${photo.description || photo.alt_description || 'No description'}\n` +
                  `📷 **Photographer:** ${photo.user.name} (@${photo.user.username})\n` +
                  `📐 **Dimensions:** ${photo.width}×${photo.height}px\n` +
                  `🎨 **Color:** ${photo.color}\n` +
                  `💙 **Likes:** ${photo.likes}\n` +
                  `📅 **Created:** ${new Date(photo.created_at).toLocaleDateString()}\n` +
                  `🔗 **Unsplash URL:** ${photo.links.html}\n` +
                  `🖼️ **Image URLs:**\n` +
                  `   - Full: ${photo.urls.full}\n` +
                  `   - Regular: ${photo.urls.regular}\n` +
                  `   - Small: ${photo.urls.small}\n` +
                  `   - Thumbnail: ${photo.urls.thumb}\n\n` +
                  `⚖️ **Attribution:** ${this.unsplashClient.generateAttribution(photo)}\n\n` +
                  `👤 **Photographer Info:**\n` +
                  `   - Profile: ${photo.user.links.html}\n` +
                  `   - Bio: ${photo.user.bio || 'No bio available'}\n` +
                  `   - Location: ${photo.user.location || 'Not specified'}\n`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error getting image details: ${error instanceof Error ? error.message : 'Unknown error'}`,
          },
        ],
        isError: true,
      };
    }
  }

  private async handleGetImageUrl(args: any) {
    const { photo_id, width, height, quality = 80, fit = 'crop' } = args;

    try {
      const photo = await this.unsplashClient.getPhotoDetails(photo_id);
      
      let baseUrl = photo.urls.raw;
      if (width && height) {
        baseUrl = this.unsplashClient.generateImageUrl(baseUrl, width, height, fit, quality);
      } else if (width) {
        baseUrl = this.unsplashClient.generateImageUrl(baseUrl, width, undefined, fit, quality);
      } else if (height) {
        baseUrl = this.unsplashClient.generateImageUrl(baseUrl, undefined, height, fit, quality);
      }

      await this.unsplashClient.triggerDownload(photo.links.download_location);

      return {
        content: [
          {
            type: 'text',
            text: `**Optimized Image URL for ${photo.id}**\n\n` +
                  `🔗 **URL:** ${baseUrl}\n` +
                  `📐 **Original Dimensions:** ${photo.width}×${photo.height}px\n` +
                  `${width ? `📏 **Requested Width:** ${width}px\n` : ''}` +
                  `${height ? `📏 **Requested Height:** ${height}px\n` : ''}` +
                  `🎚️ **Quality:** ${quality}%\n` +
                  `✂️ **Fit Mode:** ${fit}\n\n` +
                  `⚖️ **Attribution:** ${this.unsplashClient.generateAttribution(photo)}\n\n` +
                  `💡 **Tip:** Use this URL directly in your HTML/CSS. The image is automatically optimized for the web.`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error generating image URL: ${error instanceof Error ? error.message : 'Unknown error'}`,
          },
        ],
        isError: true,
      };
    }
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
  }
}

const server = new UnsplashMCPServer();
server.run().catch(console.error);