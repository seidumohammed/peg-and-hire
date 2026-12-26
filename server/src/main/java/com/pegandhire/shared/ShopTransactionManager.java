package com.pegandhire.shared;

import jakarta.persistence.EntityManagerFactory;
import java.util.UUID;
import org.springframework.orm.jpa.EntityManagerHolder;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.stereotype.Component;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Tells PostgreSQL the current shop at the start of every transaction.
 * The setting ends with the transaction, so the next user of the same
 * connection never inherits it.
 */
@Component("transactionManager")
class ShopTransactionManager extends JpaTransactionManager {

    private static final long serialVersionUID = 1L;

    ShopTransactionManager(EntityManagerFactory factory) {
        super(factory);
    }

    @Override
    protected void doBegin(Object transaction, TransactionDefinition definition) {
        super.doBegin(transaction, definition);
        UUID shop = ShopContext.currentOrNull();
        if (shop == null) {
            return;
        }
        try {
            var holder = (EntityManagerHolder) TransactionSynchronizationManager
                    .getResource(obtainEntityManagerFactory());
            holder.getEntityManager()
                    .createNativeQuery("select set_config('app.shop_id', :shop, true)", String.class)
                    .setParameter("shop", shop.toString())
                    .getSingleResult();
        } catch (RuntimeException problem) {
            doCleanupAfterCompletion(transaction);
            throw problem;
        }
    }
}
