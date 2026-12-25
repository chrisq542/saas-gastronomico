import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { verifyTenantAdminAccess } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// GET /api/admin/restaurants/[id]/products
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const access = await verifyTenantAdminAccess(params.id);
    if (!access.authorized) {
      return NextResponse.json(
        { success: false, message: access.error || 'Acceso no autorizado' },
        { status: access.status || 403 }
      );
    }

    const products = await prisma.product.findMany({
      where: { restaurantId: params.id },
      include: {
        category: {
          select: { id: true, name: true },
        },
        optionGroups: {
          orderBy: { sortOrder: 'asc' },
          include: {
            options: {
              orderBy: { sortOrder: 'asc' },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ success: true, data: products });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error.message || 'Error al obtener productos' },
      { status: 500 }
    );
  }
}

// POST /api/admin/restaurants/[id]/products
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const access = await verifyTenantAdminAccess(params.id);
    if (!access.authorized) {
      return NextResponse.json(
        { success: false, message: access.error || 'Acceso no autorizado' },
        { status: access.status || 403 }
      );
    }

    // Límite de seguridad para el Sandbox Demo
    if (access.isDemo) {
      const currentCount = await prisma.product.count({
        where: { restaurantId: params.id },
      });
      if (currentCount >= 30) {
        return NextResponse.json(
          {
            success: false,
            message:
              'Modo Demo (Sandbox): Se alcanzó el límite máximo de 30 productos de prueba.',
          },
          { status: 403 }
        );
      }
    }

    const body = await req.json();
    const { categoryId, name, description, price, imageUrl, isActive } = body;

    if (!categoryId || !name || price === undefined || Number.isNaN(Number(price)) || Number(price) < 0) {
      return NextResponse.json(
        { success: false, message: 'Categoría, nombre y precio válido (>= 0) son campos requeridos' },
        { status: 400 }
      );
    }

    const newProduct = await prisma.product.create({
      data: {
        restaurantId: params.id,
        categoryId,
        name: name.trim(),
        description: description ? description.trim() : null,
        price: Number(price),
        imageUrl: imageUrl ? imageUrl.trim() : null,
        isActive: typeof isActive === 'boolean' ? isActive : true,
      },
      include: {
        category: {
          select: { id: true, name: true },
        },
      },
    });

    revalidateTag('tenant-catalog');

    return NextResponse.json(
      { success: true, message: 'Producto creado con éxito', data: newProduct },
      { status: 201 }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error.message || 'Error al crear producto' },
      { status: 500 }
    );
  }
}

// PATCH /api/admin/restaurants/[id]/products
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const access = await verifyTenantAdminAccess(params.id);
    if (!access.authorized) {
      return NextResponse.json(
        { success: false, message: access.error || 'Acceso no autorizado' },
        { status: access.status || 403 }
      );
    }

    const body = await req.json();
    const { categoryId, name, description, price, imageUrl, isActive } = body;
    const targetId = body.productId || body.id;

    if (!targetId) {
      return NextResponse.json(
        { success: false, message: 'productId o id es requerido' },
        { status: 400 }
      );
    }

    const updateData: any = {};
    if (categoryId) updateData.categoryId = categoryId;
    if (name) updateData.name = name.trim();
    if (description !== undefined) updateData.description = description ? description.trim() : null;
    if (price !== undefined) updateData.price = Number(price);
    if (imageUrl !== undefined) updateData.imageUrl = imageUrl ? imageUrl.trim() : null;
    if (typeof isActive === 'boolean') updateData.isActive = isActive;

    const updated = await prisma.product.update({
      where: { id: targetId, restaurantId: params.id },
      data: updateData,
      include: {
        category: {
          select: { id: true, name: true },
        },
      },
    });

    revalidateTag('tenant-catalog');

    return NextResponse.json({
      success: true,
      message: 'Producto actualizado con éxito',
      data: updated,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error.message || 'Error al actualizar producto' },
      { status: 500 }
    );
  }
}

// DELETE /api/admin/restaurants/[id]/products
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const access = await verifyTenantAdminAccess(params.id);
    if (!access.authorized) {
      return NextResponse.json(
        { success: false, message: access.error || 'Acceso no autorizado' },
        { status: access.status || 403 }
      );
    }

    if (access.isDemo) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Modo Demo (Sandbox): Por seguridad, la eliminación de productos está deshabilitada en la tienda de prueba. Puedes crear o editar productos libremente.',
        },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const productId = searchParams.get('productId') || searchParams.get('id');

    if (!productId) {
      return NextResponse.json(
        { success: false, message: 'productId o id es requerido' },
        { status: 400 }
      );
    }

    await prisma.product.delete({
      where: { id: productId, restaurantId: params.id },
    });

    revalidateTag('tenant-catalog');

    return NextResponse.json({
      success: true,
      message: 'Producto eliminado correctamente',
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error.message || 'Error al eliminar producto' },
      { status: 500 }
    );
  }
}
