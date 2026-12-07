const axios = require('axios');
const serviceDiscovery = require('../discovery/client');
const config = require('../config');

class ServiceCommunication {
    constructor() {
        this.serviceClients = new Map();
        this.circuitBreakers = new Map();
    }

    /**
     * Get service client with circuit breaker
     */
    async getServiceClient(serviceName) {
        if (this.serviceClients.has(serviceName)) {
            return this.serviceClients.get(serviceName);
        }

        const serviceConfig = config.services[serviceName];
        if (!serviceConfig) {
            throw new Error(`Service ${serviceName} not configured`);
        }

        // Try to discover service from Eureka first
        if (config.discovery.enabled) {
            try {
                // Discovery có thể treo nếu Eureka không phản hồi -> giới hạn thời gian.
                const instance = await Promise.race([
                    serviceDiscovery.discoverService(serviceConfig.name),
                    new Promise((_, reject) =>
                        setTimeout(() => reject(new Error('Discovery timeout')), 3000)
                    ),
                ]);
                serviceConfig.baseUrl = instance.url;
            } catch (error) {
                console.warn(`Could not discover ${serviceName} from Eureka, using configured URL: ${error.message}`);
            }
        }

        const client = axios.create({
            baseURL: serviceConfig.baseUrl,
            timeout: 10000, // 10s default timeout
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'copyright-service/1.0.0'
            }
        });

        // Add response interceptor for circuit breaker
        client.interceptors.response.use(
            response => response,
            error => {
                this.handleServiceError(serviceName, error);
                return Promise.reject(error);
            }
        );

        this.serviceClients.set(serviceName, client);
        return client;
    }

    /**
     * Handle service errors for circuit breaker pattern
     */
    handleServiceError(serviceName, error) {
        const circuitBreaker = this.circuitBreakers.get(serviceName) || { failures: 0, lastFailure: null };

        if (error.response?.status >= 500 || error.code === 'ECONNREFUSED') {
            circuitBreaker.failures++;
            circuitBreaker.lastFailure = Date.now();

            if (circuitBreaker.failures >= 5) {
                console.warn(`🔴 Circuit breaker OPEN for ${serviceName} - Too many failures`);
            }
        }

        this.circuitBreakers.set(serviceName, circuitBreaker);
    }

    /**
     * Call identity service for user authentication (Java service)
     */
    async authenticateUser(token) {
        try {
            const identityClient = await this.getServiceClient('identity');
            const response = await identityClient.post(config.services.identity.endpoints.authenticate, { token });
            return response.data;
        } catch (error) {
            console.error('Java Identity service authentication failed:', error.message);
            throw new Error('Authentication service unavailable');
        }
    }

    /**
     * Get user profile from Java identity service
     */
    async getUserProfile(userId) {
        try {
            const identityClient = await this.getServiceClient('identity');
            const endpoint = config.services.identity.endpoints.getUser.replace('{id}', userId);
            const response = await identityClient.get(endpoint);
            return response.data;
        } catch (error) {
            console.error('Failed to get user profile from Java service:', error.message);
            return null;
        }
    }

    /**
     * Update user copyright count in Java identity service
     */
    async updateUserCopyrightCount(userAddress, increment = 1) {
        try {
            const identityClient = await this.getServiceClient('identity');
            const response = await identityClient.post(config.services.identity.endpoints.updateCopyrightCount, {
                userAddress,
                increment
            });
            return response.data;
        } catch (error) {
            console.error('Failed to update copyright count in Java service:', error.message);
            throw new Error('Identity service update failed');
        }
    }

    /**
     * Send notification to Java notification service
     */
    async sendNotification(recipient, type, message, data = {}) {
        try {
            const notificationClient = await this.getServiceClient('notification');
            const notificationData = {
                recipient,
                type,
                title: `Copyright Service - ${type}`,
                message,
                data: {
                    ...data,
                    source: 'nodejs-copyright-service',
                    serviceType: 'copyright',
                    timestamp: new Date().toISOString()
                },
                priority: 'normal',
                channels: ['email', 'in-app']
            };

            await notificationClient.post(config.services.notification.endpoints.sendNotification, notificationData);
        } catch (error) {
            console.warn('Java Notification service unavailable:', error.message);
        }
    }

    /**
     * Synchronize copyright data with other services
     */
    async syncCopyrightData(copyrightData) {
        const syncPromises = [];

        // Send notification to owner
        syncPromises.push(this.sendNotification(
            copyrightData.ownerAddress,
            'copyright_registered',
            'Your document has been successfully registered for copyright protection.',
            { copyrightId: copyrightData.id }
        ));

        // Get user profile for additional context
        syncPromises.push(this.getUserProfile(copyrightData.ownerAddress));

        try {
            const results = await Promise.allSettled(syncPromises);
            console.log('✅ Data synchronization completed:', results.length, 'services updated');
            return results;
        } catch (error) {
            console.error('❌ Data synchronization failed:', error.message);
            throw error;
        }
    }

    /**
     * Health check all dependent services
     */
    async healthCheck() {
        const healthResults = {};

        // Timeout riêng cho health probe: ngắn hơn timeout mặc định để /health
        // không bị treo khi dependency chậm hoặc không phản hồi.
        const HEALTH_PROBE_TIMEOUT = 3000;

        await Promise.all(
            Object.keys(config.services).map(async (serviceName) => {
                try {
                    const client = await this.getServiceClient(serviceName);
                    const startedAt = Date.now();
                    const response = await client.get('/health', { timeout: HEALTH_PROBE_TIMEOUT });
                    healthResults[serviceName] = {
                        status: 'UP',
                        responseTime: Date.now() - startedAt,
                        ...response.data
                    };
                } catch (error) {
                    healthResults[serviceName] = {
                        status: 'DOWN',
                        error: error.message
                    };
                }
            })
        );

        return healthResults;
    }

    /**
     * Get circuit breaker status
     */
    getCircuitBreakerStatus() {
        const status = {};
        for (const [serviceName, circuitBreaker] of this.circuitBreakers.entries()) {
            status[serviceName] = {
                failures: circuitBreaker.failures,
                lastFailure: circuitBreaker.lastFailure,
                state: circuitBreaker.failures >= 5 ? 'OPEN' : 'CLOSED'
            };
        }
        return status;
    }
}

module.exports = new ServiceCommunication();
