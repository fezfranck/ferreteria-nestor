"use client";
import { useState, useEffect } from "react";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { useConfig } from "../context/ConfigContext";
import { supabase } from "../lib/supabase";
import { ESTADOS_PEDIDO } from "../lib/constants";
import { validarTelefonoArgentino } from "../lib/whatsapp";
import AddressForm, { Direccion } from "./AddressForm";

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export default function CartDrawer({ isOpen, onClose }: Props) {
  const { items, addItem, removeItem, decrementItem, total, count, clearCart } = useCart();
  const { user } = useAuth();
  const { config } = useConfig();

  const DIRECCION_LOCAL: Direccion = {
    provincia: "Santa Fe",
    localidad: "Recreo",
    calle: config.direccion ? config.direccion.split(",")[0] : "Ignacio Crespo 1136",
    altura: "",
    piso: "",
    indicaciones: "Retiro en el local",
    codigoPostal: "3018",
    lat: null,
    lon: null,
  };

  // Estados de checkout
  const [comprando, setComprando] = useState(false);
  const [checkoutExitoso, setCheckoutExitoso] = useState(false);
  const [pedidoId, setPedidoId] = useState<number | null>(null);

  // Formulario para invitado
  const [mostrarFormInvitado, setMostrarFormInvitado] = useState(false);
  const [invitadoNombre, setInvitadoNombre] = useState("");
  const [invitadoEmail, setInvitadoEmail] = useState("");
  const [invitadoTelefono, setInvitadoTelefono] = useState("");
  const [errorForm, setErrorForm] = useState("");

  // Teléfono de contacto para usuario logueado
  const [usuarioTelefono, setUsuarioTelefono] = useState("");

  // Paso de dirección
  const [mostrarFormDireccion, setMostrarFormDireccion] = useState(false);
  const [direccion, setDireccion] = useState<Direccion | null>(null);

  // Estados para método de entrega, resumen y pagos
  const costoEnvioConfig = config.costo_envio ?? 0;
  const envioDomicilioHabilitado = config.envio_domicilio_habilitado !== false;
  const formasPagoConfig = config.formas_pago && config.formas_pago.length > 0 ? config.formas_pago : ["Efectivo", "Transferencia bancaria"];
  const [mostrarMetodoEntrega, setMostrarMetodoEntrega] = useState(false);
  const [metodoEntrega, setMetodoEntrega] = useState<"domicilio" | "retiro" | null>(null);
  const [mostrarResumen, setMostrarResumen] = useState(false);
  const [formaPago, setFormaPago] = useState<string>("Efectivo");

  useEffect(() => {
    if (formasPagoConfig.length > 0 && !formasPagoConfig.includes(formaPago)) {
      setFormaPago(formasPagoConfig[0]);
    }
  }, [formasPagoConfig, formaPago]);

  async function procesarCompra(nombre: string, email: string, telefono: string, direccionEnvio: Direccion | null, userId: string | null = null) {
    // El superadmin pudo desactivar el envío mientras el cliente estaba en el checkout.
    if (metodoEntrega === "domicilio" && !envioDomicilioHabilitado) {
      setErrorForm("El envío a domicilio no está disponible en este momento. Elegí retiro en el local.");
      setMostrarResumen(false);
      setMostrarFormDireccion(false);
      setMetodoEntrega("retiro");
      setDireccion(null);
      setMostrarMetodoEntrega(true);
      return;
    }

    setComprando(true);
    setErrorForm("");

    const finalCostoEnvio = metodoEntrega === "domicilio" ? costoEnvioConfig : 0;
    const totalPedido = total + finalCostoEnvio;

    try {
      const pedidoAInsertar: Record<string, unknown> = {
        cliente_nombre: nombre,
        cliente_email: email,
        total: totalPedido,
        items: items.map(item => ({
          id: item.id,
          name: item.name,
          brand: item.brand,
          price: item.price,
          quantity: item.quantity,
          icon: item.icon
        })),
        estado: ESTADOS_PEDIDO.PENDIENTE_REVISION,
        creado_en: new Date().toISOString(),
        metodo_entrega: metodoEntrega,
        costo_envio: finalCostoEnvio,
        forma_pago: formaPago || "Efectivo"
      };

      if (direccionEnvio) {
        pedidoAInsertar.direccion_envio = direccionEnvio;
      }

      if (telefono?.trim()) {
        pedidoAInsertar.cliente_telefono = telefono.trim();
      }

      if (userId) {
        pedidoAInsertar.user_id = userId;
      }

      let { data, error } = await supabase
        .from("pedidos")
        .insert([pedidoAInsertar])
        .select();

      // Si falla por foreign key en user_id (ej: usuario no sincronizado en auth.users):
      if (error && (error.message?.includes("user_id") || error.code === "23503")) {
        console.warn("Fallo de clave foránea user_id en pedidos. Reintentando sin user_id...");
        delete pedidoAInsertar.user_id;
        const reintentoUser = await supabase
          .from("pedidos")
          .insert([pedidoAInsertar])
          .select();
        data = reintentoUser.data;
        error = reintentoUser.error;
      }

      // Si falla porque la columna direccion_envio aún no fue creada en la tabla de Supabase:
      if (error && (error.message?.includes("direccion_envio") || error.code === "PGRST204")) {
        console.warn("Columna direccion_envio no disponible en Supabase. Guardando dirección en nota_staff como respaldo.");
        delete pedidoAInsertar.direccion_envio;
        if (direccionEnvio) {
          const dirTexto = `[Dirección de entrega]: ${direccionEnvio.calle || ""} ${direccionEnvio.altura || ""}${direccionEnvio.piso ? ` (Piso/Dpto: ${direccionEnvio.piso})` : ""}, ${direccionEnvio.localidad || ""}, ${direccionEnvio.provincia || ""} (CP: ${direccionEnvio.codigoPostal || ""})${direccionEnvio.indicaciones ? ` - Ref: ${direccionEnvio.indicaciones}` : ""}`;
          pedidoAInsertar.nota_staff = dirTexto;
        }
        const reintento = await supabase
          .from("pedidos")
          .insert([pedidoAInsertar])
          .select();
        data = reintento.data;
        error = reintento.error;
      }

      if (error) {
        console.error("Error creating order:", error);
        setErrorForm(`No pudimos registrar tu solicitud: ${error.message || "Error en la base de datos"}. Intentalo de nuevo.`);
      } else {
        const nuevoId = data && data[0] ? data[0].id : Math.floor(1000 + Math.random() * 9000);
        setPedidoId(nuevoId);
        setCheckoutExitoso(true);
        clearCart();
      }
    } catch (err) {
      console.error("Connection error:", err);
      setErrorForm("Error de conexión al procesar la compra.");
    } finally {
      setComprando(false);
    }
  }

  function handleFinalizarClick() {
    if (user) {
      // Usuario logueado: directo al paso de método de entrega
      if (!envioDomicilioHabilitado) setMetodoEntrega("retiro");
      setMostrarMetodoEntrega(true);
    } else {
      // Invitado: primero pedimos datos de contacto
      setMostrarFormInvitado(true);
    }
  }

  function handleFormInvitadoSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!invitadoNombre.trim() || !invitadoEmail.trim()) {
      setErrorForm("Por favor completa los campos de nombre y correo.");
      return;
    }
    const valTel = validarTelefonoArgentino(invitadoTelefono);
    if (!valTel.valido) {
      setErrorForm(valTel.error || "El celular es obligatorio.");
      return;
    }
    setErrorForm("");
    setInvitadoTelefono(valTel.limpio || invitadoTelefono.trim());
    setMostrarFormInvitado(false);
    if (!envioDomicilioHabilitado) setMetodoEntrega("retiro");
    setMostrarMetodoEntrega(true);
  }

  function handleDireccionValida(direccionRecibida: Direccion) {
    setDireccion(direccionRecibida);
  }

  function handleConfirmarPedido() {
    if (user) {
      const valTel = validarTelefonoArgentino(usuarioTelefono);
      if (!valTel.valido) {
        setErrorForm(valTel.error || "El celular es obligatorio.");
        return;
      }
      procesarCompra(user.nombre, user.email, valTel.limpio || usuarioTelefono.trim(), direccion, user.id);
    } else {
      const valTel = validarTelefonoArgentino(invitadoTelefono);
      if (!valTel.valido) {
        setErrorForm(valTel.error || "El celular es obligatorio.");
        return;
      }
      procesarCompra(invitadoNombre, invitadoEmail, valTel.limpio || invitadoTelefono.trim(), direccion, null);
    }
  }

  function handleVolverDesdeDireccion() {
    setMostrarFormDireccion(false);
    setMostrarMetodoEntrega(true);
    setDireccion(null);
  }

  function resetState() {
    setCheckoutExitoso(false);
    setPedidoId(null);
    setMostrarFormInvitado(false);
    setMostrarMetodoEntrega(false);
    setMostrarFormDireccion(false);
    setMostrarResumen(false);
    setMetodoEntrega(null);
    setDireccion(null);
    setFormaPago(formasPagoConfig.length > 0 ? formasPagoConfig[0] : "Efectivo");
    setInvitadoNombre("");
    setInvitadoEmail("");
    setInvitadoTelefono("");
    setUsuarioTelefono("");
    setErrorForm("");
    onClose();
  }

  const inputStyle = {
    width: "100%",
    padding: "9px 12px",
    fontSize: "13px",
    borderRadius: "8px",
    border: "1.5px solid rgba(0,0,0,0.12)",
    outline: "none",
    background: "#fafafa",
    color: "#1A1A1A"
  };

  return (
    <>
      {/* FONDO OSCURO */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 transition-opacity"
          onClick={resetState}
        />
      )}

      {/* PANEL LATERAL */}
      <div className={`fixed top-0 right-0 h-full w-full max-w-md bg-white z-50 shadow-2xl transition-transform duration-300 flex flex-col ${isOpen ? "translate-x-0" : "translate-x-full"}`}>

        {/* HEADER */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-black/8 flex-shrink-0">
          <div>
            <h2 className="font-bold text-lg">Mi carrito</h2>
            <p className="text-sm text-gray-400">{count} {count === 1 ? "producto" : "productos"}</p>
          </div>
          <button
            onClick={resetState}
            className="text-gray-400 hover:text-black text-2xl leading-none transition-colors"
          >
            ✕
          </button>
        </div>

        {/* CONTENIDO PRINCIPAL */}
        <div className="flex-1 overflow-y-auto px-6 py-4 flex flex-col">

          {checkoutExitoso ? (
            /* SOLICITUD RECIBIDA */
            <div className="flex flex-col items-center justify-center text-center gap-4 py-8 my-auto animate-fade-in">
              <div className="w-20 h-20 bg-blue-50 rounded-full flex items-center justify-center text-5xl border border-blue-200 shadow-sm">
                📋
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#1B87C8] bg-blue-50 px-3 py-1 rounded-full border border-blue-100">
                  Pre-compra registrada
                </span>
                <h3 className="font-black text-3xl uppercase text-gray-900 mt-2" style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>
                  ¡Solicitud Recibida!
                </h3>
              </div>
              <div className="bg-[#F0F7FD] border border-[#D6EAF8] rounded-xl px-4 py-2 text-xs text-[#1B87C8] font-bold">
                Pedido <span className="text-base font-black text-[#1569A0]">#{pedidoId}</span>
              </div>
              <p className="text-sm text-gray-600 max-w-xs leading-relaxed">
                Registramos tu solicitud correctamente. Nuestro equipo verificará el stock disponible en el local y te contactará por teléfono o email para coordinar el pago y la entrega.
              </p>
              <div className="bg-amber-50 border border-amber-200/80 rounded-xl p-3.5 text-xs text-amber-900 text-left w-full flex items-start gap-2.5">
                <span className="text-base flex-shrink-0">⚠️</span>
                <div>
                  <div className="font-bold">No realizás ningún pago en este paso</div>
                  <div className="text-amber-800 text-[11px] mt-0.5">El pago se coordina directamente con el vendedor una vez que confirmemos la disponibilidad de tus productos.</div>
                </div>
              </div>
              <button
                onClick={resetState}
                className="mt-3 bg-[#1B87C8] hover:bg-[#1569A0] text-white text-sm font-semibold px-8 py-3 rounded-full transition-colors w-full shadow-sm"
              >
                Entendido, seguir navegando
              </button>
            </div>
          ) : items.length === 0 ? (
            /* CARRITO VACÍO */
            <div className="flex flex-col items-center justify-center h-full text-center gap-3 my-auto">
              <div className="text-6xl">🛒</div>
              <p className="font-semibold text-gray-600">Tu carrito está vacío</p>
              <p className="text-sm text-gray-400">Agregá productos para empezar</p>
              <button
                onClick={onClose}
                className="mt-4 bg-[#1B87C8] text-white text-sm font-semibold px-6 py-2 rounded-full hover:bg-[#1569A0] transition-colors"
              >
                Ver productos
              </button>
            </div>
          ) : mostrarResumen ? (
            /* PASO DE RESUMEN DEL PEDIDO */
            <div className="flex flex-col gap-4 py-4 animate-fade-in">
              <div>
                <h3 className="font-bold text-base text-gray-900">Resumen del pedido</h3>
                <p className="text-xs text-gray-500">Revisá los detalles de tu solicitud antes de enviarla.</p>
              </div>

              {/* Lista de productos en el resumen */}
              <div className="flex flex-col gap-2 max-h-48 overflow-y-auto mb-2 border border-black/5 rounded-xl p-3 bg-gray-50/50">
                {items.map((item) => (
                  <div key={item.id} className="flex justify-between items-center text-xs py-1.5 border-b border-black/5 last:border-0">
                    <div className="flex-1 min-w-0 pr-3">
                      <div className="font-semibold text-gray-955 truncate">{item.name}</div>
                      <div className="text-[10px] text-gray-400">{item.brand} (x{item.quantity})</div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="font-bold text-gray-900">${(item.price * item.quantity).toLocaleString("es-AR")}</div>
                      <div className="text-[9px] text-gray-400">c/u: ${item.price.toLocaleString("es-AR")}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Detalle de entrega */}
              {metodoEntrega === "domicilio" ? (
                <div className="bg-[#F0F7FD] border border-[#1B87C8]/10 rounded-xl p-3 text-xs">
                  <div className="font-bold text-gray-900 mb-1 flex items-center gap-1">📍 Dirección de envío</div>
                  <p className="text-gray-700 font-medium">
                    {direccion?.calle} {direccion?.altura} {direccion?.piso && `, Piso/Depto: ${direccion.piso}`}
                  </p>
                  <p className="text-gray-500">
                    {direccion?.localidad}, {direccion?.provincia} (CP {direccion?.codigoPostal})
                  </p>
                  {direccion?.indicaciones && (
                    <p className="text-gray-500 italic mt-1">Ref: {direccion.indicaciones}</p>
                  )}
                </div>
              ) : (
                <div className="bg-green-50 border border-green-200/50 rounded-xl p-3 text-xs">
                  <div className="font-bold text-gray-900 mb-1 flex items-center gap-1">🏪 Retiro en el local</div>
                  <p className="text-gray-700 font-medium">Ignacio Crespo 1136</p>
                  <p className="text-gray-500">Recreo, Santa Fe (CP 3018)</p>
                  <p className="text-gray-400 mt-1 italic">Retiralo gratis en nuestra sucursal.</p>
                </div>
              )}

              {/* Datos de contacto para usuario logueado */}
              {user && (
                <div className="bg-gray-50 border border-black/5 rounded-xl p-3 text-xs">
                  <div className="font-bold text-gray-900 mb-1 flex items-center gap-1">👤 Datos de contacto</div>
                  <p className="text-gray-700 font-medium">{user.nombre} ({user.email})</p>
                  <div className="mt-2">
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      Celular / WhatsApp (Obligatorio) *
                    </label>
                    <input
                      type="tel"
                      style={inputStyle}
                      value={usuarioTelefono}
                      onChange={(e) => setUsuarioTelefono(e.target.value.replace(/[^\d\s\-\(\)\+]/g, ""))}
                      placeholder="Ej: 3425128458 (10 dígitos, sin 0 ni 15)"
                      required
                    />
                    <span className="text-[10px] text-gray-500 mt-1 block">
                      💡 Ingresá código de área sin el 0 y número directo sin el 15. Te contactaremos por WhatsApp.
                    </span>
                  </div>
                </div>
              )}

              {/* Desglose de totales */}
              <div className="border-t border-dashed border-black/10 pt-3 text-xs flex flex-col gap-1.5">
                <div className="flex justify-between text-gray-500">
                  <span>Subtotal productos</span>
                  <span>${total.toLocaleString("es-AR")}</span>
                </div>
                <div className="flex justify-between text-gray-500">
                  <span>Costo de envío</span>
                  {metodoEntrega === "domicilio" ? (
                    <span>${costoEnvioConfig.toLocaleString("es-AR")}</span>
                  ) : (
                    <span className="text-[#16A34A] font-bold">Gratis</span>
                  )}
                </div>
                <div className="flex justify-between text-sm font-bold text-gray-900 border-t pt-2 mt-1">
                  <span>Total final</span>
                  <span className="text-lg text-[#1B87C8] font-black">
                    ${(total + (metodoEntrega === "domicilio" ? costoEnvioConfig : 0)).toLocaleString("es-AR")}
                  </span>
                </div>
              </div>

              {/* Selector de forma de pago */}
              <div className="mt-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">Forma de Pago *</label>
                <div className="flex flex-col gap-2">
                  {formasPagoConfig.map((fp) => (
                    <label
                      key={fp}
                      className={`flex items-center gap-3 p-3 rounded-lg border text-xs cursor-pointer transition-all ${
                        formaPago === fp
                          ? "border-[#1B87C8] bg-[#F0F7FD] font-bold text-gray-900"
                          : "border-black/10 text-gray-700 hover:border-black/20"
                      }`}
                    >
                      <input
                        type="radio"
                        name="formaPago"
                        value={fp}
                        checked={formaPago === fp}
                        onChange={() => setFormaPago(fp)}
                        className="accent-[#1B87C8] h-4 w-4"
                      />
                      {fp}
                    </label>
                  ))}
                </div>
              </div>

              {errorForm && (
                <div className="bg-red-50 text-red-600 border border-red-100 text-xs px-3 py-2.5 rounded-lg mt-2">
                  ❌ {errorForm}
                </div>
              )}

              <div className="flex gap-3 mt-3">
                <button
                  type="button"
                  onClick={() => {
                    setMostrarResumen(false);
                    if (metodoEntrega === "domicilio") {
                      setMostrarFormDireccion(true);
                    } else {
                      setMostrarMetodoEntrega(true);
                      setDireccion(null);
                    }
                  }}
                  className="flex-1 py-3 border border-black/10 hover:border-black/25 text-gray-600 rounded-full text-xs font-semibold transition-all"
                >
                  Volver
                </button>
                <button
                  type="button"
                  onClick={handleConfirmarPedido}
                  disabled={!formaPago || comprando}
                  className="flex-1 py-3 bg-[#1B87C8] hover:bg-[#1569A0] disabled:bg-gray-400 text-white rounded-full text-xs font-semibold transition-all"
                >
                  {comprando ? "Enviando solicitud..." : "Enviar solicitud de compra"}
                </button>
              </div>
            </div>
          ) : mostrarFormDireccion ? (
            /* PASO DE DIRECCIÓN DE ENVÍO */
            <div className="flex flex-col gap-4 py-4 animate-fade-in">
              <div>
                <h3 className="font-bold text-base text-gray-900">Dirección de envío</h3>
                <p className="text-xs text-gray-500">Verificamos que la dirección exista antes de confirmar el pedido.</p>
              </div>

              <AddressForm onDireccionValida={handleDireccionValida} />

              {errorForm && (
                <div className="bg-red-50 text-red-600 border border-red-100 text-xs px-3 py-2.5 rounded-lg">
                  ❌ {errorForm}
                </div>
              )}

              {!direccion && (
                <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-center">
                  ⚠️ Por favor completá tu dirección y presioná <strong>&quot;Verificar dirección&quot;</strong> para continuar.
                </div>
              )}

              <div className="flex gap-3 mt-2">
                <button
                  type="button"
                  onClick={handleVolverDesdeDireccion}
                  className="flex-1 py-3 border border-black/10 hover:border-black/25 text-gray-600 rounded-full text-xs font-semibold transition-all"
                >
                  Volver
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMostrarFormDireccion(false);
                    setMostrarResumen(true);
                  }}
                  disabled={!direccion}
                  className="flex-1 py-3 bg-[#1B87C8] hover:bg-[#1569A0] disabled:bg-gray-400 text-white rounded-full text-xs font-semibold transition-all"
                >
                  Continuar al resumen →
                </button>
              </div>
            </div>
          ) : mostrarMetodoEntrega ? (
            /* PASO DE MÉTODO DE ENTREGA */
            <div className="flex flex-col gap-5 py-4 animate-fade-in">
              <div>
                <h3 className="font-bold text-base text-gray-900">Método de entrega</h3>
                <p className="text-xs text-gray-500">Seleccioná cómo querés recibir tu compra.</p>
              </div>

              <div className="flex flex-col gap-3">
                {/* Opción Domicilio */}
                {envioDomicilioHabilitado ? (
                  <div
                    className={metodoEntrega === "domicilio" ? "flex flex-col items-center gap-2 p-4 rounded-xl border-2 border-[#1B87C8] bg-[#F0F7FD] cursor-pointer text-center transition-all w-full" : "flex flex-col items-center gap-2 p-4 rounded-xl border border-black/10 hover:border-black/20 cursor-pointer text-center transition-all w-full"}
                    onClick={() => setMetodoEntrega("domicilio")}
                  >
                    <span className="text-3xl">🚚</span>
                    <div>
                      <div className="font-bold text-sm text-gray-900">Envío a domicilio</div>
                      <div className="text-xs text-gray-500">Recibí el pedido en tu puerta.</div>
                      <div className="text-xs font-bold text-[#1B87C8] mt-1">
                        Costo: ${costoEnvioConfig.toLocaleString("es-AR")}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    aria-disabled="true"
                    className="flex flex-col items-center gap-2 p-4 rounded-xl border border-dashed border-black/10 bg-gray-50 text-center w-full opacity-60 cursor-not-allowed"
                  >
                    <span className="text-3xl grayscale">🚚</span>
                    <div>
                      <div className="font-bold text-sm text-gray-500">Envío a domicilio</div>
                      <div className="text-xs text-gray-500">No disponible por el momento.</div>
                    </div>
                  </div>
                )}

                {/* Opción Retiro */}
                <div
                  className={metodoEntrega === "retiro" ? "flex flex-col items-center gap-2 p-4 rounded-xl border-2 border-[#1B87C8] bg-[#F0F7FD] cursor-pointer text-center transition-all w-full" : "flex flex-col items-center gap-2 p-4 rounded-xl border border-black/10 hover:border-black/20 cursor-pointer text-center transition-all w-full"}
                  onClick={() => setMetodoEntrega("retiro")}
                >
                  <span className="text-3xl">🏪</span>
                  <div>
                    <div className="font-bold text-sm text-gray-900">Retiro en el local</div>
                    <div className="text-xs text-gray-500">Ignacio Crespo 1136, Recreo.</div>
                    <div className="text-xs font-bold text-[#16A34A] mt-1">
                      Gratis
                    </div>
                  </div>
                </div>
              </div>

              {errorForm && (
                <div className="bg-red-50 text-red-600 border border-red-100 text-xs px-3 py-2.5 rounded-lg">
                  ❌ {errorForm}
                </div>
              )}

              <div className="flex gap-3 mt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMostrarMetodoEntrega(false);
                    if (user) {
                      // Volver al carrito, se controla al ocultar mostrarMetodoEntrega
                    } else {
                      setMostrarFormInvitado(true);
                    }
                  }}
                  className="flex-1 py-3 border border-black/10 hover:border-black/25 text-gray-600 rounded-full text-xs font-semibold transition-all"
                >
                  Volver
                </button>
                <button
                  type="button"
                  disabled={!metodoEntrega || (metodoEntrega === "domicilio" && !envioDomicilioHabilitado)}
                  onClick={() => {
                    if (metodoEntrega === "domicilio" && !envioDomicilioHabilitado) return;
                    setMostrarMetodoEntrega(false);
                    if (metodoEntrega === "domicilio") {
                      setMostrarFormDireccion(true);
                    } else {
                      setDireccion(DIRECCION_LOCAL);
                      setMostrarResumen(true);
                    }
                  }}
                  className="flex-1 py-3 bg-[#1B87C8] hover:bg-[#1569A0] disabled:bg-gray-400 text-white rounded-full text-xs font-semibold transition-all"
                >
                  Continuar →
                </button>
              </div>
            </div>
          ) : mostrarFormInvitado ? (
            /* FORMULARIO DE INVITADO */
            <div className="flex flex-col gap-5 py-4 animate-fade-in">
              <div>
                <h3 className="font-bold text-base text-gray-900">Completa tus datos</h3>
                <p className="text-xs text-gray-500">Necesitamos estos datos para registrar tu solicitud de pre-compra.</p>
              </div>

              {errorForm && (
                <div className="bg-red-50 text-red-600 border border-red-100 text-xs px-3 py-2.5 rounded-lg">
                  ❌ {errorForm}
                </div>
              )}

              <form onSubmit={handleFormInvitadoSubmit} className="flex flex-col gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-1.5">Nombre Completo *</label>
                  <input
                    type="text"
                    required
                    style={inputStyle}
                    value={invitadoNombre}
                    onChange={e => setInvitadoNombre(e.target.value)}
                    placeholder="Ej. Juan Pérez"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-1.5">Email *</label>
                  <input
                    type="email"
                    required
                    style={inputStyle}
                    value={invitadoEmail}
                    onChange={e => setInvitadoEmail(e.target.value)}
                    placeholder="ejemplo@correo.com"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                    Celular / WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    style={inputStyle}
                    value={invitadoTelefono}
                    onChange={e => setInvitadoTelefono(e.target.value.replace(/[^\d\s\-\(\)\+]/g, ""))}
                    placeholder="Ej: 3425128458 (10 dígitos, sin 0 ni 15)"
                  />
                  <span className="text-[10px] text-gray-500 mt-1 block">
                    💡 Ingresá código de área sin el 0 y número directo sin el 15. Te contactaremos por WhatsApp.
                  </span>
                </div>

                <div className="flex gap-3 mt-2">
                  <button
                    type="button"
                    onClick={() => setMostrarFormInvitado(false)}
                    className="flex-1 py-3 border border-black/10 hover:border-black/25 text-gray-600 rounded-full text-xs font-semibold transition-all"
                  >
                    Volver al carrito
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 bg-[#1B87C8] hover:bg-[#1569A0] text-white rounded-full text-xs font-semibold transition-all"
                  >
                    Continuar →
                  </button>
                </div>
              </form>

              <div className="text-center text-xs text-gray-400 mt-4 border-t pt-4">
                ¿Ya tienes una cuenta? <br />
                Cierra este panel e inicia sesión haciendo clic en <strong className="text-gray-600">&quot;Mi Cuenta&quot;</strong> en la barra superior.
              </div>
            </div>
          ) : (
            /* LISTADO DE ITEMS DEL CARRITO */
            <div className="flex flex-col gap-4">
              {items.map((item) => (
                <div key={item.id} className="flex items-center gap-4 bg-[#F0F7FD] rounded-xl p-3 border border-[#F0F7FD] hover:border-[#1B87C8]/20 transition-all">
                  <div className="text-4xl w-14 h-14 bg-white rounded-lg flex items-center justify-center flex-shrink-0">
                    {item.icon || "🔌"}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] font-bold text-[#1B87C8] uppercase tracking-wide">{item.brand}</div>
                    <div className="font-semibold text-sm truncate text-gray-900">{item.name}</div>
                    <div className="text-[10px] text-gray-400 font-mono">SKU: {item.id}</div>
                    <div className="font-bold text-gray-800 mt-0.5 text-xs">
                      ${(item.price * item.quantity).toLocaleString("es-AR")}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                    <div className="flex items-center bg-white border border-black/10 rounded-full overflow-hidden shadow-sm">
                      <button
                        onClick={() => decrementItem(item.id)}
                        className="px-2 py-1 text-xs font-black text-gray-500 hover:bg-[#F0F7FD] hover:text-[#1B87C8] transition-colors"
                        type="button"
                      >
                        -
                      </button>
                      <span className="px-1 text-xs font-bold text-gray-800 min-w-[20px] text-center">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => addItem({ id: item.id, name: item.name, price: item.price, brand: item.brand, icon: item.icon })}
                        className="px-2 py-1 text-xs font-black text-gray-500 hover:bg-[#F0F7FD] hover:text-[#1B87C8] transition-colors"
                        type="button"
                      >
                        +
                      </button>
                    </div>
                    <button
                      onClick={() => removeItem(item.id)}
                      className="text-red-400 hover:text-red-600 text-xs transition-colors p-1 flex items-center gap-1"
                      title="Eliminar producto"
                      type="button"
                    >
                      <span>Eliminar</span> 🗑️
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* FOOTER CON TOTAL */}
        {!checkoutExitoso && items.length > 0 && !mostrarFormDireccion && !mostrarFormInvitado && !mostrarMetodoEntrega && !mostrarResumen && (
          <div className="px-6 py-5 border-t border-black/8 bg-white flex-shrink-0">
            <div className="flex justify-between items-center mb-4">
              <span className="text-gray-500 font-medium">Total</span>
              <span className="text-2xl font-bold text-gray-900">${total.toLocaleString("es-AR")}</span>
            </div>

            <button
              onClick={handleFinalizarClick}
              className="w-full bg-[#1B87C8] hover:bg-[#1569A0] text-white font-semibold py-3 rounded-full transition-colors mb-2 text-sm"
            >
              Finalizar compra
            </button>

            <button
              onClick={resetState}
              className="w-full border border-black/10 hover:border-[#1B87C8] text-gray-500 hover:text-[#1B87C8] font-medium py-3 rounded-full transition-colors text-xs"
            >
              Seguir comprando
            </button>
          </div>
        )}

        {/* TOTAL PARCIAL VISIBLE DURANTE OTROS PASOS DE CHECKOUT */}
        {!checkoutExitoso && items.length > 0 && (mostrarFormDireccion || mostrarMetodoEntrega || mostrarFormInvitado) && (
          <div className="px-6 py-4 border-t border-black/8 bg-white flex-shrink-0">
            <div className="flex justify-between items-center">
              <span className="text-gray-500 font-medium text-sm">Total parcial</span>
              <span className="text-xl font-bold text-gray-900">${total.toLocaleString("es-AR")}</span>
            </div>
          </div>
        )}
      </div>
    </>
  );
}